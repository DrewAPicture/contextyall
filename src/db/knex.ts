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
      ssl: sslOptions(config),
      timezone: 'Z',
    },
    pool: {
      min: 0,
      max: 10,
      // `timezone: 'Z'` only tells mysql2 to read dates as UTC. TIMESTAMP
      // columns come back in the session time zone, which defaults to the
      // server's, so pin every connection's session to UTC to match.
      afterCreate(conn: { query(sql: string, cb: (err: Error | null) => void): void }, done: (err: Error | null, conn: unknown) => void) {
        conn.query("SET time_zone = '+00:00'", (err) => done(err, conn));
      },
    },
  });
}

function sslOptions(config: Config['db']): { rejectUnauthorized: boolean; verifyIdentity?: boolean; ca?: string } | undefined {
  switch (config.ssl) {
    case 'off':
      return undefined;
    case 'verify': {
      // mysql2 skips the host name check unless verifyIdentity is set, which
      // would accept any certificate a trusted CA issued.
      const verify = { rejectUnauthorized: true, verifyIdentity: true };
      return config.sslCa ? { ...verify, ca: config.sslCa } : verify;
    }
    default:
      return { rejectUnauthorized: false };
  }
}
