// Integration tests. They need a disposable MySQL database, configured with
// TEST_DB_HOST, TEST_DB_PORT, TEST_DB_NAME, TEST_DB_USER and TEST_DB_PASSWORD.
// The tests drop and recreate every table in it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Knex } from 'knex';
import { createDb } from '../src/db/knex';
import { migrateLatest, rollbackAll } from '../src/db/migrations';
import { hashKey, parseApiKeys, syncApiKeys } from '../src/auth/keys';
import { createApp } from '../src/app';

const enabled = Boolean(process.env.TEST_DB_NAME);
const AGENT = 'cyall_test_agent_rw';
const READER = 'cyall_test_consumer_r';
const OTHER = 'cyall_test_other_project';

let db: Knex;
let app: ReturnType<typeof createApp>;

const apiKeys = [
  `wr4pped:agent:rw:${hashKey(AGENT)}:test agent`,
  `wr4pped:consumer:r:${hashKey(READER)}`,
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
    });
    await db.schema.dropTableIfExists('knex_migrations').dropTableIfExists('knex_migrations_lock');
    await db.schema.dropTableIfExists('entries').dropTableIfExists('api_keys').dropTableIfExists('projects');
    // Two concurrent boots, like preview and publish starting at once.
    await Promise.all([migrateLatest(db), migrateLatest(db)]);
    await syncApiKeys(db, parseApiKeys(apiKeys));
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
  const url = (key: string, project = 'wr4pped') => `/v1/projects/${project}/entries/${key}`;

  it('migrations and key sync are idempotent', async () => {
    expect(await db('projects').count({ n: '*' }).first()).toEqual({ n: 2 });
    expect(await db('api_keys').count({ n: '*' }).first()).toEqual({ n: 3 });
    expect(await migrateLatest(db)).toEqual([]);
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
    expect(got.headers.etag).toBe('"v1"');

    await request(app).put(url('prs/42')).set(auth(AGENT)).send({ title: 'Fix', merged: false }).expect(201);
    const json = await request(app).get(url('prs/42')).set(auth(READER)).expect(200);
    expect(json.body).toEqual({ title: 'Fix', merged: false });
    const env = await request(app).get(url('prs/42') + '?meta=1').set(auth(READER)).expect(200);
    expect(env.body).toMatchObject({ key: 'prs/42', contentType: 'application/json', version: 1, value: { title: 'Fix', merged: false } });
  });

  it('bumps the version on update and honours If-Match / If-None-Match', async () => {
    await request(app).put(url('k')).set(auth(AGENT)).type('text/plain').send('one').expect(201);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-None-Match', '*').type('text/plain').send('x').expect(412);
    await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', '"v9"').type('text/plain').send('x').expect(412);
    const ok = await request(app).put(url('k')).set(auth(AGENT)).set('If-Match', '"v1"').type('text/plain').send('two').expect(200);
    expect(ok.body.version).toBe(2);
    await request(app).delete(url('k')).set(auth(AGENT)).set('If-Match', '"v1"').expect(412);
    await request(app).delete(url('k')).set(auth(AGENT)).set('If-Match', '"v2"').expect(204);
    await request(app).get(url('k')).set(auth(AGENT)).expect(404);
  });

  it('enforces scopes', async () => {
    const res = await request(app).put(url('k')).set(auth(READER)).type('text/plain').send('x').expect(403);
    expect(res.body).toEqual({ error: 'insufficient_scope', required: 'entries:write' });
    await request(app).delete(url('k')).set(auth(READER)).expect(403);
  });

  it('validates bodies and keys', async () => {
    await request(app).put(url('bad')).set(auth(AGENT)).type('application/json').send('{nope').expect(400);
    await request(app).put(url('big')).set(auth(AGENT)).type('text/plain').send('x'.repeat(2048)).expect(413);
    await request(app).put('/v1/projects/wr4pped/entries/a//b').set(auth(AGENT)).type('text/plain').send('x').expect(400);
  });

  it('lists with prefix and pagination', async () => {
    for (const k of ['prs/1', 'prs/2', 'prs/3', 'roadmap', 'pr_x']) {
      await request(app).put(url(k)).set(auth(AGENT)).type('text/plain').send(k).expect(201);
    }
    const p1 = await request(app).get('/v1/projects/wr4pped/entries?prefix=prs/&limit=2').set(auth(READER)).expect(200);
    expect(p1.body.entries.map((e: { key: string }) => e.key)).toEqual(['prs/1', 'prs/2']);
    expect(p1.body.next).toBe('prs/2');
    const p2 = await request(app).get(`/v1/projects/wr4pped/entries?prefix=prs/&limit=2&after=${p1.body.next}`).set(auth(READER)).expect(200);
    expect(p2.body.entries.map((e: { key: string }) => e.key)).toEqual(['prs/3']);
    expect(p2.body.next).toBeNull();
    // "_" in a prefix is literal, not a LIKE wildcard.
    const lit = await request(app).get('/v1/projects/wr4pped/entries?prefix=pr_').set(auth(READER)).expect(200);
    expect(lit.body.entries.map((e: { key: string }) => e.key)).toEqual(['pr_x']);
  });

  it('revokes env-managed keys removed from API_KEYS', async () => {
    await syncApiKeys(db, parseApiKeys(`wr4pped:agent:rw:${hashKey(AGENT)}`));
    await request(app).get(url('a')).set(auth(READER)).expect(401);
    await syncApiKeys(db, parseApiKeys(apiKeys));
    await request(app).get(url('a')).set(auth(READER)).expect(404);
  });

  it('reports health', async () => {
    await request(app).get('/health').expect(200, { status: 'ok', db: 'ok' });
  });
});
