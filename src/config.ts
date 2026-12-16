import { isIP } from 'node:net';

// All configuration comes from environment variables. On GoDaddy Node.js
// Hosting, PORT and DB_* are injected by the platform; the rest are set in the
// hosting UI. Locally, copy .env.example to .env (never upload .env).

function int(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

/**
 * How to use TLS for the database connection (DB_SSL):
 * - `verify` (default): encrypt, check the certificate against DB_SSL_CA
 *   (PEM), or Node's built-in CAs when DB_SSL_CA is unset, and check that it
 *   names DB_HOST (or DB_SSL_SERVERNAME when that is set). MySQL 8
 *   authenticates with caching_sha2_password, whose first login sends the
 *   password inside TLS, so the certificate is checked to keep a man in the
 *   middle from reading it.
 * - `required`: encrypt, without checking the server's certificate (for a
 *   database with a self-signed certificate and no CA to check it against).
 * - `off`: plain TCP, for local databases without TLS.
 */
export type DbSsl = 'required' | 'verify' | 'off';

function dbSsl(raw: string | undefined): DbSsl {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === '') return 'verify';
  if (v === 'required' || v === 'verify' || v === 'off') return v;
  throw new Error('DB_SSL must be required, verify or off');
}

function dbSslServername(raw: string | undefined): string | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  // mysql2 sends no server name for an IP, and Node then checks the
  // certificate against "localhost" instead.
  if (isIP(v)) throw new Error('DB_SSL_SERVERNAME must be a host name, not an IP address');
  return v;
}

export interface Config {
  port: number;
  db: {
    host: string | undefined;
    port: number;
    database: string | undefined;
    user: string | undefined;
    password: string | undefined;
    ssl: DbSsl;
    sslCa: string | undefined;
    /**
     * The host name the database's certificate is issued for, when the app
     * reaches the database by another name (such as localhost or an IP).
     * Only used with `verify`.
     */
    sslServername?: string;
  };
  apiKeys: string;
  maxEntryBytes: number;
}

export function loadConfig(): Config {
  return {
    port: int('PORT', process.env.PORT, 3000),
    db: {
      host: process.env.DB_HOST,
      port: int('DB_PORT', process.env.DB_PORT, 3306),
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl: dbSsl(process.env.DB_SSL),
      // Hosting panels often store multi-line values with literal \n.
      sslCa: process.env.DB_SSL_CA?.replace(/\\n/g, '\n') || undefined,
      sslServername: dbSslServername(process.env.DB_SSL_SERVERNAME),
    },
    apiKeys: process.env.API_KEYS ?? '',
    maxEntryBytes: int('MAX_ENTRY_BYTES', process.env.MAX_ENTRY_BYTES, 1024 * 1024),
  };
}
