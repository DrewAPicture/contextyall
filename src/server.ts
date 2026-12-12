import { loadConfig } from './config';
import { createDb } from './db/knex';
import { migrateLatest } from './db/migrations';
import { parseApiKeys, syncApiKeys } from './auth/keys';
import { createApp } from './app';

async function main() {
  const config = loadConfig();
  const db = createDb(config.db);

  // The platform only runs install, build and start, so schema setup happens
  // here. If it fails, exit rather than serve a half-migrated schema.
  const applied = await migrateLatest(db);
  if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);

  const keys = parseApiKeys(config.apiKeys);
  await syncApiKeys(db, keys);
  console.log(`API keys synced: ${keys.length} active from API_KEYS`);
  if (!keys.length) console.warn('API_KEYS is empty, so every API request will be rejected.');

  const app = createApp(db, { maxEntryBytes: config.maxEntryBytes });
  const server = app.listen(config.port, () => {
    console.log(`ContextY'all listening on ${config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.destroy().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Startup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
