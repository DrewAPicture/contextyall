// Integration tests. They need a disposable MySQL database, configured with
// TEST_DB_HOST, TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER and TEST_DB_PASSWORD
// (TEST_DB_SSL defaults to required, since test databases have self-signed
// certificates; set it to off for a local database without TLS).
// The tests drop and recreate every table in it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Knex } from 'knex';
import { createDb } from '../src/db/knex';
import { migrateLatest, rollbackAll, runMigrations, withBootLock } from '../src/db/migrations';
import { hashKey, parseApiKeys, syncApiKeys } from '../src/auth/keys';
import { createApp } from '../src/app';

const enabled = Boolean(process.env.TEST_DB_NAME);
const AGENT = 'cyall_test_agent_rw';
const READER = 'cyall_test_consumer_r';
const OTHER = 'cyall_test_other_project';

let db: Knex;
let app: ReturnType<typeof createApp>;

const apiKeys = [
  `my-app:agent:rw:${hashKey(AGENT)}:test agent`,
  `my-app:consumer:r:${hashKey(READER)}`,
  `otherproj:agent:rw:${hashKey(OTHER)}`,
].join(',');

describe.skipIf(!enabled)('ContextY\'all API', () => {
  beforeAll(async () => {
    db = createDb({
      host: process.env.TEST_DB_HOST ?? '127.0.0.1',
      port: Number(process.env.TEST_DB_PORT ?? 3306),
      database: process.env.TEST_DB_NAME,
      user: process.env.TEST_DB_USER,
      password: process.env.TEST_DB_PASSWORD,
      ssl: (process.env.TEST_DB_SSL as 'required' | 'verify' | 'off' | undefined) ?? 'required',
      sslCa: undefined,
    });
    await db.schema.dropTableIfExists('knex_migrations').dropTableIfExists('knex_migrations_lock');
    await db.schema.dropTableIfExists('entries').dropTableIfExists('api_keys').dropTableIfExists('projects');
    // Concurrent boots, like preview and publish starting at once (see src/server.ts).
    const boot = () => withBootLock(db, async () => {
      await runMigrations(db);
      await syncApiKeys(db, parseApiKeys(apiKeys));
    });
    await Promise.all([boot(), boot(), boot()]);
    await syncApiKeys(db, parseApiKeys(apiKeys)); // repeat boot is a no-op
    app = createApp(db, { maxEntryBytes: 1024 });
  });

  afterAll(async () => {
    await rollbackAll(db);
    await db.destroy();
  });

  beforeEach(async () => {
    await db('entries').del();
  });

  const auth = (k: string) => ({ Authorization: `Bearer ${k}` });
  const url = (key: string, project = 'my-app') => `/v1/projects/${project}/entries/${key}`;

  it('migrations and key sync are idempotent', async () => {
    expect(await db('projects').count({ n: '*' }).first()).toEqual({ n: 2 });
    expect(await db('api_keys').count({ n: '*' }).first()).toEqual({ n: 3 });
    expect(await migrateLatest(db)).toEqual([]);
    // Unique keys and foreign keys are created with each table, not by later ALTERs.
    const [idx] = await db.raw(
      "SELECT CONSTRAINT_NAME AS name FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE IN ('UNIQUE', 'FOREIGN KEY') ORDER BY CONSTRAINT_NAME",
    );
    expect(idx.map((r: { name: string }) => r.name)).toEqual([
      'api_keys_key_hash_unique',
      'api_keys_project_id_foreign',
      'entries_project_id_entry_key_unique',
      'entries_project_id_foreign',
      'projects_project_key_unique',
    ]);
    // A boot killed mid-migration leaves Knex's lock flag set; the next boot clears it.
    await db('knex_migrations_lock').update({ is_locked: 1 });
    expect(await migrateLatest(db)).toEqual([]);
    // A newer build (preview) recorded a migration this build doesn't have; boot still works.
    await db('knex_migrations').insert({ name: '9999_from_newer_build', batch: 99, migration_time: new Date() });
    try {
      expect(await migrateLatest(db)).toEqual([]);
    } finally {
      await db('knex_migrations').where({ name: '9999_from_newer_build' }).del();
    }
  });

  it('rejects missing and unknown tokens', async () => {
    await request(app).get(url('a')).expect(401);
    await request(app).get(url('a')).set(auth('nope')).expect(401);
  });

  it('hides other projects behind 404', async () => {
    await request(app).get(url('a', 'otherproj')).set(auth(AGENT)).expect(404);
    await request(app).get('/v1/projects/otherproj/entries').set(auth(AGENT)).expect(404);
  });

  it('round-trips text and JSON', async () => {
    const created = await request(app).put(url('notes/today')).set(auth(AGENT)).type('text/plain').send('hello').expect(201);
    expect(created.body).toMatchObject({ key: 'notes/today', contentType: 'text/plain', version: 1 });
    const got = await request(app).get(url('notes/today')).set(auth(READER)).expect(200);
    expect(got.text).toBe('hello');
    expect(got.headers.etag).toMatch(/^"\d+-v1"$/);
    expect(got.headers.etag).toBe(created.body.etag);

    await request(app).put(url('prs/42')).set(auth(AGENT)).send({ title: 'Fix', merged: false }).expect(201);
    const json = await request(app).get(url('prs/42')).set(auth(READER)).expect(200);
    expect(json.body).toEqual({ title: 'Fix', merged: false });
    const env = await request(app).get(url('prs/42') + '?meta=1').set(auth(READER)).expect(200);
    expect(env.body).toMatchObject({ key: 'prs/42', contentType: 'application/json', version: 1, value: { title: 'Fix', merged: false } });
  });

  it('returns the stored JSON text unchanged in ?meta=1', async () => {
    const raw = '{"id": 12345678901234567890, "n": 1.50}';
    await request(app).put(url('big')).set(auth(AGENT)).type('application/json').send(raw).expect(201);
    const env = await request(app).get(url('big') + '?meta=1').set(auth(READER)).expect(200);
    expect(env.headers['content-type']).toMatch(/^application\/json/);
    expect(env.text.endsWith(`"value":${raw}}`)).toBe(true);
    expect(JSON.parse(env.text)).toMatchObject({ key: 'big', contentType: 'application/json', version: 1 });
  });

  it('bumps the version on update and honours If-Match / If-None-Match', async () => {
    const one = await request(app).put(url('k')).set(auth(AGENT)).type('text/plain').send('one').expect(201);
    const v1 = one.headers.etag as string;
    const id = /^"(\d+)-v1"$/.exec(v1)![1];
    await request(app).put(url('k')).set(auth(AGENT)).set('If-None-Match', '*').type('text/plain').send('x').expect(412);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-None-Match', v1).type('text/plain').send('x').expect(400);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', '"v1"').type('text/plain').send('x').expect(400);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', `"${id}-v9"`).type('text/plain').send('x').expect(412);
    const ok = await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', v1).type('text/plain').send('two').expect(200);
    expect(ok.body.version).toBe(2);
    expect(ok.headers.etag).toBe(`"${id}-v2"`);
    await request(app).delete(url('k')).set(auth(AGENT)).set('If-Match', v1).expect(412);
    await request(app).delete(url('k')).set(auth(AGENT)).set('If-Match', ok.headers.etag).expect(204);
    await request(app).get(url('k')).set(auth(AGENT)).expect(404);

    // A recreated entry starts again at v1 but gets a new ETag, so the old
    // v1 ETag can't overwrite or delete it.
    const again = await request(app).put(url('k')).set(auth(AGENT)).type('text/plain').send('new').expect(201);
    expect(again.headers.etag).not.toBe(v1);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', v1).type('text/plain').send('stale').expect(412);
    await request(app).delete(url('k')).set(auth(AGENT)).set('If-Match', v1).expect(412);
    await request(app).get(url('k')).set(auth(READER)).set('If-None-Match', v1).expect(200);
    const list = await request(app).get(url('').replace(/\/$/, '') + '?prefix=k').set(auth(READER)).expect(200);
    expect(list.body.entries[0].etag).toBe(again.headers.etag);
  });

  it('decides conditional GETs by ETag, not the one-second Last-Modified', async () => {
    const created = await request(app).put(url('k')).set(auth(AGENT)).type('text/plain').send('one').expect(201);
    const id = /^"(\d+)-v1"$/.exec(created.headers.etag)![1];
    const first = await request(app).get(url('k')).set(auth(READER)).expect(200);
    const lastModified = first.headers['last-modified'];
    expect(lastModified).toBeTruthy();
    // A second write within the same second keeps the same Last-Modified.
    await request(app).put(url('k')).set(auth(AGENT)).type('text/plain').send('two').expect(200);
    const again = await request(app).get(url('k')).set(auth(READER)).set('If-Modified-Since', lastModified).expect(200);
    expect(again.text).toBe('two');
    await request(app).get(url('k') + '?meta=1').set(auth(READER)).set('If-Modified-Since', lastModified).expect(200);
    await request(app).get(url('k')).set(auth(READER)).set('If-None-Match', `"${id}-v2"`).expect(304);
    await request(app).get(url('k')).set(auth(READER)).set('If-None-Match', `"${id}-v1"`).expect(200);
  });

  it('enforces scopes', async () => {
    const res = await request(app).put(url('k')).set(auth(READER)).type('text/plain').send('x').expect(403);
    expect(res.body).toEqual({ error: 'insufficient_scope', required: 'entries:write' });
    await request(app).delete(url('k')).set(auth(READER)).expect(403);
  });

  it('validates bodies and keys', async () => {
    await request(app).put(url('bad')).set(auth(AGENT)).type('application/json').send('{nope').expect(400);
    await request(app).put(url('big')).set(auth(AGENT)).type('text/plain').send('x'.repeat(2048)).expect(413);
    await request(app).put('/v1/projects/my-app/entries/a//b').set(auth(AGENT)).type('text/plain').send('x').expect(400);
    // A trailing space would collide with the key without it (PAD SPACE collation).
    await request(app).put(url('notes')).set(auth(AGENT)).type('text/plain').send('A').expect(201);
    await request(app).put(url('notes%20')).set(auth(AGENT)).type('text/plain').send('B').expect(400);
    expect((await request(app).get(url('notes')).set(auth(AGENT)).expect(200)).text).toBe('A');
    // Content-Type must be type/subtype and fit the column.
    await request(app).put(url('ct')).set(auth(AGENT)).set('Content-Type', 'application/' + 'x'.repeat(200)).send('x').expect(400, { error: 'invalid_content_type' });
    await request(app).put(url('ct')).set(auth(AGENT)).set('Content-Type', 'html').send('x').expect(400);
    // Values are UTF-8 text: other bytes and charsets are refused, not changed.
    await request(app).put(url('bin')).set(auth(AGENT)).set('Content-Type', 'image/png').send(Buffer.from([0x89, 0x50, 0xff, 0xfe])).expect(415, { error: 'invalid_utf8' });
    await request(app).put(url('l1')).set(auth(AGENT)).set('Content-Type', 'text/plain; charset=iso-8859-1').send(Buffer.from([0x63, 0x61, 0x66, 0xe9])).expect(415, { error: 'unsupported_charset' });
    await request(app).put(url('u8')).set(auth(AGENT)).set('Content-Type', 'text/plain; charset=UTF-8').send(Buffer.from('café ✓', 'utf8')).expect(201);
    expect((await request(app).get(url('u8')).set(auth(AGENT)).expect(200)).text).toBe('café ✓');
  });

  it('handles concurrent creates without errors', async () => {
    const put = (k: string) => request(app).put(url(k)).set(auth(AGENT)).type('text/plain').send(k);
    // Different new keys in the same index gap can deadlock on gap locks.
    const diff = await Promise.all(Array.from({ length: 6 }, (_, i) => put(`race/k${i}`)));
    expect(diff.map((r) => r.status)).toEqual(Array(6).fill(201));
    // The same new key: one create, the rest replace it.
    const same = await Promise.all(Array.from({ length: 6 }, () => put('race/same')));
    expect(same.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 201]);
    expect((await request(app).get(url('race/same') + '?meta=1').set(auth(AGENT))).body.version).toBe(6);
  });

  it('rejects API_KEYS labels too long for the name column', () => {
    expect(() => parseApiKeys(`my-app:agent:rw:${hashKey('x')}:${'n'.repeat(256)}`)).toThrow(/label/);
  });

  it('rejects a hash listed twice in API_KEYS', () => {
    expect(() => parseApiKeys(`app-a:agent:rw:${hashKey('x')},app-b:consumer:r:${hashKey('x')}`)).toThrow(/already listed/);
  });

  it('lists with prefix and pagination', async () => {
    for (const k of ['prs/1', 'prs/2', 'prs/3', 'roadmap', 'pr_x']) {
      await request(app).put(url(k)).set(auth(AGENT)).type('text/plain').send(k).expect(201);
    }
    const p1 = await request(app).get('/v1/projects/my-app/entries?prefix=prs/&limit=2').set(auth(READER)).expect(200);
    expect(p1.body.entries.map((e: { key: string }) => e.key)).toEqual(['prs/1', 'prs/2']);
    expect(p1.body.next).toBe('prs/2');
    const p2 = await request(app).get(`/v1/projects/my-app/entries?prefix=prs/&limit=2&after=${p1.body.next}`).set(auth(READER)).expect(200);
    expect(p2.body.entries.map((e: { key: string }) => e.key)).toEqual(['prs/3']);
    expect(p2.body.next).toBeNull();
    // "_" in a prefix is literal, not a LIKE wildcard.
    const lit = await request(app).get('/v1/projects/my-app/entries?prefix=pr_').set(auth(READER)).expect(200);
    expect(lit.body.entries.map((e: { key: string }) => e.key)).toEqual(['pr_x']);
  });

  it('revokes env-managed keys removed from API_KEYS', async () => {
    await syncApiKeys(db, parseApiKeys(`my-app:agent:rw:${hashKey(AGENT)}`));
    await request(app).get(url('a')).set(auth(READER)).expect(401);
    await syncApiKeys(db, parseApiKeys(apiKeys));
    await request(app).get(url('a')).set(auth(READER)).expect(404);
  });

  it('reports health', async () => {
    await request(app).get('/health').expect(200, { status: 'ok', db: 'ok' });
  });
});
