import express, { Router, type Request, type Response } from 'express';
import type { Knex } from 'knex';
import { requireKey } from '../auth/middleware';

const MAX_KEY_LENGTH = 255;
const LIST_DEFAULT = 100;
const LIST_MAX = 1000;
// Concurrent creates can deadlock on InnoDB gap locks (the locking read of a
// missing key), even for different keys. InnoDB rolls back one transaction, so
// it is safe to run it again after a short random delay.
// A create that loses a duplicate-key race is retried the same way.
// Under load (dozens of concurrent creates in one key range) a request can
// lose several rounds in a row, so allow plenty of attempts and back off
// exponentially, with full jitter, to spread the retries out.
const DEADLOCK_ATTEMPTS = 12;
const RETRY_BASE_MS = 5;
const RETRY_MAX_MS = 250;

class RetryAttempt extends Error {}

interface EntryRow {
  id: number;
  entry_key: string;
  content_type: string;
  value: string;
  version: number;
  created_at: Date;
  updated_at: Date;
}

function entryKey(req: Request): string | null {
  const raw = req.params.key as unknown;
  const key = Array.isArray(raw) ? raw.join('/') : String(raw ?? '');
  if (!key || key.length > MAX_KEY_LENGTH) return null;
  // No control characters, and no empty path segments ("a//b", trailing "/").
  if (/[\u0000-\u001f\u007f]/.test(key) || key.split('/').some((s) => s === '')) return null;
  // utf8mb4_bin pads with spaces when comparing, so "notes " would match the
  // row for "notes". Reject a trailing space rather than alias the two.
  if (key.endsWith(' ')) return null;
  return key;
}

function baseType(header: string | undefined): string {
  return (header ?? 'text/plain').split(';')[0]!.trim().toLowerCase() || 'text/plain';
}

/** The charset parameter of a Content-Type, lowercased, or undefined. */
function charsetParam(header: string | undefined): string | undefined {
  const m = /;\s*charset\s*=\s*"?([^";\s]+)"?/i.exec(header ?? '');
  return m ? m[1]!.toLowerCase() : undefined;
}

// Values are stored as UTF-8 text, so other charsets and bytes that aren't
// valid UTF-8 are rejected rather than silently changed.
const UTF8_CHARSETS = new Set(['utf-8', 'utf8', 'us-ascii']);
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

// A `type/subtype` media type (RFC 9110 tokens) that fits content_type VARCHAR(127).
const MEDIA_TYPE = /^[!#$%&'*+.^_`|~0-9a-z-]+\/[!#$%&'*+.^_`|~0-9a-z-]+$/;
const MAX_CONTENT_TYPE_LENGTH = 127;

function isJson(type: string): boolean {
  return type === 'application/json' || type.endsWith('+json');
}

// The ETag carries the row id as well as the version, so an entry that is
// deleted and recreated (which restarts at v1) never reuses an old ETag.
function etag(row: Pick<EntryRow, 'id' | 'version'>): string {
  return `"${row.id}-v${row.version}"`;
}

interface Tag { id: string; version: number }

/** Parse If-Match. Returns undefined when absent, null when unparseable. */
function ifMatchTag(req: Request): Tag | undefined | null {
  const h = req.get('if-match');
  if (h === undefined) return undefined;
  const m = /^\s*(?:W\/)?"(\d+)-v(\d+)"\s*$/.exec(h);
  return m ? { id: m[1]!, version: Number(m[2]) } : null;
}

function matches(row: Pick<EntryRow, 'id' | 'version'> | undefined, tag: Tag): boolean {
  return !!row && String(row.id) === tag.id && row.version === tag.version;
}

function meta(row: EntryRow) {
  return {
    key: row.entry_key,
    contentType: row.content_type,
    version: row.version,
    etag: etag(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function entriesRouter(db: Knex, opts: { maxEntryBytes: number }): Router {
  const router = Router({ mergeParams: true });
  const read = requireKey(db, 'entries:read');
  const write = requireKey(db, 'entries:write');
  const rawBody = express.raw({ type: () => true, limit: opts.maxEntryBytes });

  // List keys (metadata only), optionally filtered by prefix. Paginate with ?after=<last key>.
  router.get('/entries', read, async (req: Request, res: Response) => {
    const prefix = typeof req.query.prefix === 'string' ? req.query.prefix : '';
    const after = typeof req.query.after === 'string' ? req.query.after : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || LIST_DEFAULT, 1), LIST_MAX);

    const q = db('entries')
      .where('project_id', req.apiKey!.projectId)
      .select('id', 'entry_key', 'content_type', 'version', 'created_at', 'updated_at', db.raw('OCTET_LENGTH(value) AS size'))
      .orderBy('entry_key')
      .limit(limit + 1);
    if (prefix) q.where('entry_key', 'like', `${prefix.replace(/[\\%_]/g, '\\$&')}%`);
    if (after) q.where('entry_key', '>', after);

    const rows = await q;
    const page = rows.slice(0, limit);
    res.json({
      entries: page.map((r) => ({ ...meta(r), size: Number(r.size) })),
      next: rows.length > limit ? page[page.length - 1].entry_key : null,
    });
  });

  // Read one entry. Returns the stored body with its content type, or a JSON
  // envelope with metadata when called with ?meta=1.
  router.get('/entries/*key', read, async (req: Request, res: Response) => {
    const key = entryKey(req);
    if (!key) return void res.status(400).json({ error: 'invalid_key' });

    const row: EntryRow | undefined = await db('entries')
      .where({ project_id: req.apiKey!.projectId, entry_key: key })
      .first();
    if (!row) return void res.status(404).json({ error: 'not_found' });

    res.set('ETag', etag(row)).set('Last-Modified', new Date(row.updated_at).toUTCString());
    // updated_at has one-second precision, so two writes in the same second
    // share a Last-Modified. Let only the ETag decide a 304: Express would
    // otherwise answer If-Modified-Since with stale 304s.
    delete req.headers['if-modified-since'];
    if (req.query.meta === '1' || req.query.meta === 'true') {
      if (!isJson(row.content_type)) return void res.json({ ...meta(row), value: row.value });
      // Splice the stored JSON text in as-is (PUT checked that it parses).
      // JSON.parse and re-serialising would round big integers and rewrite
      // the value, so ?meta=1 would disagree with a plain GET.
      const head = JSON.stringify({ ...meta(row), value: null });
      return void res.type('application/json').send(`${head.slice(0, -'null}'.length)}${row.value}}`);
    }
    res.type(row.content_type).send(row.value);
  });

  // Create or replace an entry. The request body is stored as-is (UTF-8) along
  // with its Content-Type. JSON bodies must parse. Supports If-Match: "<id>-vN" for
  // optimistic concurrency and If-None-Match: * for create-only.
  router.put('/entries/*key', write, rawBody, async (req: Request, res: Response) => {
    const key = entryKey(req);
    if (!key) return void res.status(400).json({ error: 'invalid_key' });

    const contentType = baseType(req.get('content-type'));
    if (contentType.length > MAX_CONTENT_TYPE_LENGTH || !MEDIA_TYPE.test(contentType)) {
      return void res.status(400).json({ error: 'invalid_content_type' });
    }
    const charset = charsetParam(req.get('content-type'));
    if (charset !== undefined && !UTF8_CHARSETS.has(charset)) {
      return void res.status(415).json({ error: 'unsupported_charset' });
    }
    let value: string;
    try {
      value = Buffer.isBuffer(req.body) ? utf8.decode(req.body) : '';
    } catch {
      return void res.status(415).json({ error: 'invalid_utf8' });
    }
    if (isJson(contentType)) {
      try {
        JSON.parse(value);
      } catch {
        return void res.status(400).json({ error: 'invalid_json' });
      }
    }
    const expected = ifMatchTag(req);
    if (expected === null) return void res.status(400).json({ error: 'invalid_if_match' });
    // Only `If-None-Match: *` (create-only) is supported. Reject anything else
    // rather than silently ignoring it and overwriting.
    const ifNoneMatch = req.get('if-none-match');
    if (ifNoneMatch !== undefined && ifNoneMatch.trim() !== '*') {
      return void res.status(400).json({ error: 'invalid_if_none_match' });
    }
    const createOnly = ifNoneMatch !== undefined;

    const { projectId, id: keyId } = req.apiKey!;
    const attempt = () => db.transaction(async (trx) => {
      const current: EntryRow | undefined = await trx('entries')
        .where({ project_id: projectId, entry_key: key })
        .forUpdate()
        .first();

      if (current && createOnly) return { status: 412 as const, current };
      if (expected !== undefined && !matches(current, expected)) return { status: 412 as const, current };

      if (!current) {
        try {
          await trx('entries').insert({
            project_id: projectId,
            entry_key: key,
            content_type: contentType,
            value,
            created_by_key_id: keyId,
            updated_by_key_id: keyId,
          });
        } catch (err) {
          // Lost a race with a concurrent create of the same key (seen under
          // READ COMMITTED, where there are no gap locks). Run the attempt
          // again: it then finds the row and replaces it (200) or, for
          // If-None-Match: *, returns 412.
          if ((err as { code?: string }).code === 'ER_DUP_ENTRY') throw new RetryAttempt();
          throw err;
        }
      } else {
        await trx('entries')
          .where('id', current.id)
          .update({
            content_type: contentType,
            value,
            version: current.version + 1,
            updated_by_key_id: keyId,
            updated_at: trx.fn.now(),
          });
      }
      const row: EntryRow = await trx('entries').where({ project_id: projectId, entry_key: key }).first();
      return { status: current ? (200 as const) : (201 as const), row };
    });
    let result: Awaited<ReturnType<typeof attempt>>;
    for (let tries = 1; ; tries++) {
      try {
        result = await attempt();
        break;
      } catch (err) {
        const retryable = err instanceof RetryAttempt || (err as { code?: string }).code === 'ER_LOCK_DEADLOCK';
        if (!retryable || tries >= DEADLOCK_ATTEMPTS) throw err;
        const cap = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** tries);
        await new Promise((r) => setTimeout(r, Math.random() * cap));
      }
    }

    if (result.status === 412) {
      if (result.current) res.set('ETag', etag(result.current));
      return void res.status(412).json({ error: 'precondition_failed', currentVersion: result.current?.version ?? null });
    }
    res.status(result.status).set('ETag', etag(result.row!)).json(meta(result.row!));
  });

  router.delete('/entries/*key', write, async (req: Request, res: Response) => {
    const key = entryKey(req);
    if (!key) return void res.status(400).json({ error: 'invalid_key' });
    const expected = ifMatchTag(req);
    if (expected === null) return void res.status(400).json({ error: 'invalid_if_match' });

    const q = db('entries').where({ project_id: req.apiKey!.projectId, entry_key: key });
    if (expected !== undefined) q.where({ id: expected.id, version: expected.version });
    const deleted = await q.del();
    if (deleted) return void res.status(204).end();

    const exists = await db('entries').where({ project_id: req.apiKey!.projectId, entry_key: key }).first('id', 'version');
    if (exists) return void res.status(412).set('ETag', etag(exists)).json({ error: 'precondition_failed', currentVersion: exists.version });
    res.status(404).json({ error: 'not_found' });
  });

  return router;
}
