import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Router, type Request, type Response } from 'express';
import { css, js } from '../usage/assets';
import { findPage, renderPage, type RenderContext } from '../usage/render';

// package.json sits two levels up from both src/routes and dist/routes.
const VERSION: string = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')).version;

/** The public API usage reference: HTML pages under /usage. No API key needed. */
export function usageRouter(opts: { maxEntryBytes: number }): Router {
  const router = Router();

  const asset = (type: string, body: string) => (_req: Request, res: Response) => {
    // Pages link assets with ?v=<version>, so a new release fetches them fresh.
    res.type(type).set('Cache-Control', 'public, max-age=86400').send(body);
  };
  router.get('/assets/usage.css', asset('css', css));
  router.get('/assets/usage.js', asset('js', js));

  router.get(['/', '/*slug'], (req: Request, res: Response) => {
    const raw = req.params.slug as unknown;
    const slug = Array.isArray(raw) ? raw.filter(Boolean).join('/') : '';
    const found = findPage(slug);
    const ctx: RenderContext = {
      origin: `${req.protocol}://${req.get('host') ?? 'localhost'}`,
      maxEntryBytes: opts.maxEntryBytes,
      version: VERSION,
    };
    res.status(found ? 200 : 404)
      .type('html')
      .set('Cache-Control', 'public, max-age=300')
      .send(renderPage(found, ctx));
  });

  return router;
}
