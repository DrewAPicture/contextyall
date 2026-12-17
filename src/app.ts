import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { Knex } from 'knex';
import { entriesRouter } from './routes/entries';
import { usageRouter } from './routes/usage';

export function createApp(db: Knex, opts: { maxEntryBytes: number }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);
  app.use(helmet());

  app.get('/', (_req, res) => {
    res.json({ name: "ContextY'all", status: 'ok' });
  });

  app.get('/health', async (_req, res) => {
    try {
      await db.raw('SELECT 1');
      res.json({ status: 'ok', db: 'ok' });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'unreachable' });
    }
  });

  app.use('/usage', usageRouter(opts));
  app.use('/v1/projects/:projectKey', entriesRouter(db, opts));

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = typeof err?.status === 'number' ? err.status : 500;
    if (status === 413) return void res.status(413).json({ error: 'entry_too_large' });
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'internal_error' : 'bad_request' });
  };
  app.use(onError);

  return app;
}
