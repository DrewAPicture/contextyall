import knex, { Knex } from 'knex';
import type { Config } from '../config';

export function createDb(config: Config['db']): Knex {
  const missing = (['host', 'database', 'user'] as const).filter((k) => !config[k]);
  if (missing.length) {
    throw new Error(`Missing database config: ${missing.map((k) => `DB_${k === 'database' ? 'NAME' : k.toUpperCase()}`).join(', ')}`);
  }
  return knex({
    client: 'mysql2',
    connection: {
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.user,
      password: config.password,
      charset: 'utf8mb4',
      timezone: 'Z',
    },
    pool: { min: 0, max: 10 },
  });
}
