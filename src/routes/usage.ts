import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Router, type Request, type Response } from 'express';
import { css, js } from '../usage/assets';
import { findPage, renderPage, type RenderContext } from '../usage/render';

// package.json sits two levels up from both src/routes and dist/routes.
const VERSION: string = JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')).version;

// A host name, IPv4 address or [IPv6] address, with an optional port.
const HOST = /^(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i;

/** The origin to print in examples: http or https, and a well-formed host. */
function requestOrigin(req: Request): string {
  const protocol = req.protocol === 'http' ? 'http' : 'https';
  const host = req.get('host') ?? '';
  return `${protocol}://${HOST.test(host) ? host : 'localhost'}`;
}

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
      origin: requestOrigin(req),
      maxEntryBytes: opts.maxEntryBytes,
      version: VERSION,
    };
    // The pages print the request's origin in every example, and the client
    // controls Host and X-Forwarded-Proto. Keep them out of shared caches so
    // one request can't change the base URL other readers copy.
    res.status(found ? 200 : 404)
      .type('html')
      .set('Cache-Control', 'private, max-age=300')
      .set('Vary', 'Host, X-Forwarded-Proto')
      .send(renderPage(found, ctx));
  });

  return router;
}
