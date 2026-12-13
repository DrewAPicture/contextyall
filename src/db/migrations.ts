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
      // MySQL commits each DDL statement on its own, so a failed run can leave
      // earlier tables behind, and the rerun skips tables that already exist.
      // Each table is therefore created by ONE statement, with its unique keys
      // and foreign keys inline: Knex's createTable adds those afterwards as
      // separate ALTERs, and a run that died between them would leave a table
      // the rerun skips without its constraints.
      await db.raw(`
        CREATE TABLE IF NOT EXISTS \`projects\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`project_key\` varchar(64) NOT NULL COLLATE utf8mb4_bin,
          \`name\` varchar(255) NULL,
          \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY \`projects_project_key_unique\` (\`project_key\`)
        ) DEFAULT CHARACTER SET utf8mb4
      `);

      await db.raw(`
        CREATE TABLE IF NOT EXISTS \`api_keys\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`project_id\` bigint unsigned NOT NULL,
          \`name\` varchar(255) NULL,
          -- Who is calling: an autonomous agent or an API consumer (app, script, CI job).
          \`kind\` enum('agent', 'consumer') NOT NULL,
          -- Comma-separated scopes, e.g. "entries:read,entries:write".
          \`scopes\` varchar(255) NOT NULL,
          -- SHA-256 of the raw key. The raw key is never stored.
          \`key_hash\` varchar(64) NOT NULL,
          -- True when the key comes from the API_KEYS env var (synced on boot).
          \`env_managed\` boolean NOT NULL DEFAULT 0,
          \`last_used_at\` timestamp NULL,
          \`revoked_at\` timestamp NULL,
          \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY \`api_keys_key_hash_unique\` (\`key_hash\`),
          CONSTRAINT \`api_keys_project_id_foreign\` FOREIGN KEY (\`project_id\`)
            REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4
      `);

      await db.raw(`
        CREATE TABLE IF NOT EXISTS \`entries\` (
          \`id\` bigint unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY,
          \`project_id\` bigint unsigned NOT NULL,
          -- Binary collation: keys are case-sensitive and sort byte-wise.
          \`entry_key\` varchar(255) NOT NULL COLLATE utf8mb4_bin,
          \`content_type\` varchar(127) NOT NULL,
          \`value\` LONGTEXT NOT NULL,
          \`version\` int unsigned NOT NULL DEFAULT 1,
          \`created_by_key_id\` bigint unsigned NULL,
          \`updated_by_key_id\` bigint unsigned NULL,
          \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE KEY \`entries_project_id_entry_key_unique\` (\`project_id\`, \`entry_key\`),
          CONSTRAINT \`entries_project_id_foreign\` FOREIGN KEY (\`project_id\`)
            REFERENCES \`projects\` (\`id\`) ON DELETE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4
      `);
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
  // Preview may run newer code than publish against the same database, so the
  // ledger can list migrations this build doesn't have. Knex would refuse to
  // run ("migration directory is corrupt") and the older build couldn't boot;
  // since migrations stay additive, skip that check and run only what's ours.
  const [, applied] = await db.migrate.latest({
    migrationSource: source,
    disableMigrationsListValidation: true,
  });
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
