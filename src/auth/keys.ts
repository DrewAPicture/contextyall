import { createHash, randomBytes } from 'node:crypto';
import type { Knex } from 'knex';

export const KEY_PREFIX = 'cyall_';
export type KeyKind = 'agent' | 'consumer';
export type Scope = 'entries:read' | 'entries:write';

const SCOPE_SHORTHAND: Record<string, Scope[]> = {
  r: ['entries:read'],
  w: ['entries:write'],
  rw: ['entries:read', 'entries:write'],
};

export function hashKey(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function generateKey(): string {
  return KEY_PREFIX + randomBytes(32).toString('base64url');
}

export interface KeySpec {
  projectKey: string;
  kind: KeyKind;
  scopes: Scope[];
  hash: string;
  name: string;
}

export const PROJECT_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** Length of the api_keys.name column. */
export const MAX_KEY_NAME_LENGTH = 255;

/**
 * Parse the API_KEYS env var. Format, one key per item, separated by commas
 * or newlines:
 *
 *   <projectKey>:<agent|consumer>:<r|w|rw>:<sha256 hash>[:<label>]
 *
 * Only hashes go in the environment. `npm run key:new` prints a ready line.
 */
export function parseApiKeys(raw: string): KeySpec[] {
  const seen = new Set<string>();
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((item, i) => {
      const [projectKey, kind, perms, hash, ...label] = item.split(':');
      const where = `API_KEYS item ${i + 1}`;
      if (!projectKey || !PROJECT_KEY_PATTERN.test(projectKey)) throw new Error(`${where}: invalid project key`);
      if (kind !== 'agent' && kind !== 'consumer') throw new Error(`${where}: kind must be agent or consumer`);
      const scopes = SCOPE_SHORTHAND[perms ?? ''];
      if (!scopes) throw new Error(`${where}: permissions must be r, w or rw`);
      if (!hash || !/^[a-f0-9]{64}$/.test(hash)) throw new Error(`${where}: hash must be 64 lowercase hex characters`);
      if (seen.has(hash)) throw new Error(`${where}: this hash is already listed in API_KEYS`);
      seen.add(hash);
      const name = label.join(':') || `${projectKey} ${kind}`;
      if (name.length > MAX_KEY_NAME_LENGTH) throw new Error(`${where}: label must be at most ${MAX_KEY_NAME_LENGTH} characters`);
      return { projectKey, kind, scopes, hash, name };
    });
}

/**
 * Make the database match API_KEYS: create missing projects, insert new keys,
 * update kind/scopes on existing ones, and revoke env-managed keys that were
 * removed from API_KEYS. Idempotent, so it is safe on every boot.
 */
export async function syncApiKeys(db: Knex, specs: KeySpec[]): Promise<void> {
  await db.transaction(async (trx) => {
    for (const projectKey of new Set(specs.map((s) => s.projectKey))) {
      await trx('projects').insert({ project_key: projectKey, name: projectKey }).onConflict('project_key').ignore();
    }
    const projects = await trx('projects').select('id', 'project_key');
    const idByKey = new Map(projects.map((p) => [p.project_key as string, p.id as number]));

    for (const s of specs) {
      await trx('api_keys')
        .insert({
          project_id: idByKey.get(s.projectKey),
          name: s.name,
          kind: s.kind,
          scopes: s.scopes.join(','),
          key_hash: s.hash,
          env_managed: true,
        })
        .onConflict('key_hash')
        .merge({
          project_id: idByKey.get(s.projectKey),
          name: s.name,
          kind: s.kind,
          scopes: s.scopes.join(','),
          env_managed: true,
          revoked_at: null,
        });
    }
    // Revoke env-managed keys that are no longer listed. Keys created any
    // other way (a future admin UI) are left alone.
    await trx('api_keys')
      .where('env_managed', true)
      .whereNotIn('key_hash', specs.map((s) => s.hash).concat(['']))
      .whereNull('revoked_at')
      .update({ revoked_at: trx.fn.now() });
  });
}

export interface AuthedKey {
  id: number;
  projectId: number;
  projectKey: string;
  kind: KeyKind;
  scopes: Scope[];
}

export async function findKey(db: Knex, raw: string): Promise<AuthedKey | null> {
  const row = await db('api_keys as k')
    .join('projects as p', 'p.id', 'k.project_id')
    .where('k.key_hash', hashKey(raw))
    .whereNull('k.revoked_at')
    .first('k.id', 'k.project_id', 'p.project_key', 'k.kind', 'k.scopes');
  if (!row) return null;
  return {
    id: Number(row.id),
    projectId: Number(row.project_id),
    projectKey: row.project_key,
    kind: row.kind,
    scopes: String(row.scopes).split(',').filter(Boolean) as Scope[],
  };
}
