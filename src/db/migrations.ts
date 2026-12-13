import type { Knex } from 'knex';

// Migrations live in code (not loose files) so they compile with the app and
// work the same under `tsc` output and tests. Rules while the app is live
// (preview and publish share ONE database):
//   - Never edit or reorder a migration once it has been published.
//   - Keep changes additive: new columns nullable or defaulted.
//   - Save renames and drops for the release that ships code expecting them.

interface Migration {
  name: string;
  up(db: Knex): Promise<void>;
  down(db: Knex): Promise<void>;
}

const migrations: Migration[] = [
  {
    name: '0001_initial',
    async up(db) {
      // MySQL commits each CREATE TABLE on its own, so a failed run can leave
      // earlier tables behind. Skip tables that exist so the rerun can finish.
      if (!(await db.schema.hasTable('projects'))) await db.schema.createTable('projects', (t) => {
        t.charset('utf8mb4');
        t.bigIncrements('id');
        t.string('project_key', 64).notNullable().unique().collate('utf8mb4_bin');
        t.string('name', 255).nullable();
        t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
        t.timestamp('updated_at').notNullable().defaultTo(db.fn.now());
      });

      if (!(await db.schema.hasTable('api_keys'))) await db.schema.createTable('api_keys', (t) => {
        t.charset('utf8mb4');
        t.bigIncrements('id');
        t.bigInteger('project_id').unsigned().notNullable().references('id').inTable('projects').onDelete('CASCADE');
        t.string('name', 255).nullable();
        // Who is calling: an autonomous agent or an API consumer (app, script, CI job).
        t.enu('kind', ['agent', 'consumer']).notNullable();
        // Comma-separated scopes, e.g. "entries:read,entries:write".
        t.string('scopes', 255).notNullable();
        // SHA-256 of the raw key. The raw key is never stored.
        t.string('key_hash', 64).notNullable().unique();
        // True when the key comes from the API_KEYS env var (synced on boot).
        t.boolean('env_managed').notNullable().defaultTo(false);
        t.timestamp('last_used_at').nullable();
        t.timestamp('revoked_at').nullable();
        t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
      });

      if (!(await db.schema.hasTable('entries'))) await db.schema.createTable('entries', (t) => {
        t.charset('utf8mb4');
        t.bigIncrements('id');
        t.bigInteger('project_id').unsigned().notNullable().references('id').inTable('projects').onDelete('CASCADE');
        // Binary collation: keys are case-sensitive and sort byte-wise.
        t.string('entry_key', 255).notNullable().collate('utf8mb4_bin');
        t.string('content_type', 127).notNullable();
        t.specificType('value', 'LONGTEXT').notNullable();
        t.integer('version').unsigned().notNullable().defaultTo(1);
        t.bigInteger('created_by_key_id').unsigned().nullable();
        t.bigInteger('updated_by_key_id').unsigned().nullable();
        t.timestamp('created_at').notNullable().defaultTo(db.fn.now());
        t.timestamp('updated_at').notNullable().defaultTo(db.fn.now());
        t.unique(['project_id', 'entry_key']);
      });
    },
    async down(db) {
      await db.schema.dropTableIfExists('entries');
      await db.schema.dropTableIfExists('api_keys');
      await db.schema.dropTableIfExists('projects');
    },
  },
];

const source: Knex.MigrationSource<Migration> = {
  getMigrations: async () => migrations,
  getMigrationName: (m) => m.name,
  getMigration: async (m) => ({ up: m.up, down: m.down }),
};

const LOCK_NAME = 'contextyall_migrate';
const LOCK_TIMEOUT_SECONDS = 60;

/**
 * Run `fn` while holding a MySQL named lock, so boot work that preview and
 * publish both do (migrations, API key sync) runs one boot at a time.
 * Named locks belong to a connection, so one connection is held for the whole
 * run. `fn` must not take the lock again.
 */
export async function withBootLock<T>(db: Knex, fn: () => Promise<T>): Promise<T> {
  const conn = await db.client.acquireConnection();
  try {
    const [rows] = await conn.promise().query('SELECT GET_LOCK(?, ?) AS got', [LOCK_NAME, LOCK_TIMEOUT_SECONDS]);
    if (!rows[0] || Number(rows[0].got) !== 1) {
      throw new Error(`Timed out waiting for the boot lock after ${LOCK_TIMEOUT_SECONDS}s`);
    }
    try {
      return await fn();
    } finally {
      await conn.promise().query('SELECT RELEASE_LOCK(?)', [LOCK_NAME]);
    }
  } finally {
    await db.client.releaseConnection(conn);
  }
}

/** Run pending migrations. Call it only inside withBootLock. */
export async function runMigrations(db: Knex): Promise<string[]> {
  // Knex's own lock flag stays set if a boot was killed mid-migration, which
  // would block every later boot. The named lock already makes this run
  // exclusive, so clear the flag first.
  await db.migrate.forceFreeMigrationsLock({ migrationSource: source });
  const [, applied] = await db.migrate.latest({ migrationSource: source });
  return applied as string[];
}

/**
 * Run pending migrations. Safe to call on every boot, and safe when preview
 * and publish boot at the same time: a MySQL named lock serialises the runs,
 * and Knex's ledger table skips migrations that already ran.
 */
export async function migrateLatest(db: Knex): Promise<string[]> {
  return withBootLock(db, () => runMigrations(db));
}

export async function rollbackAll(db: Knex): Promise<void> {
  await db.migrate.rollback({ migrationSource: source }, true);
}
