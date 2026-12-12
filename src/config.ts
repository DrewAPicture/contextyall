// All configuration comes from environment variables. On GoDaddy Node.js
// Hosting, PORT and DB_* are injected by the platform; the rest are set in the
// hosting UI. Locally, copy .env.example to .env (never upload .env).

function int(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer`);
  return n;
}

export interface Config {
  port: number;
  db: {
    host: string | undefined;
    port: number;
    database: string | undefined;
    user: string | undefined;
    password: string | undefined;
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
    },
    apiKeys: process.env.API_KEYS ?? '',
    maxEntryBytes: int('MAX_ENTRY_BYTES', process.env.MAX_ENTRY_BYTES, 1024 * 1024),
  };
}
