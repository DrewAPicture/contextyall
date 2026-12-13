import type { Request, Response, NextFunction, RequestHandler } from 'express';
import type { Knex } from 'knex';
import { findKey, type AuthedKey, type Scope } from './keys';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiKey?: AuthedKey;
    }
  }
}

/**
 * Bearer-token auth scoped to the :projectKey in the URL. A key for another
 * project gets 404, so callers can't probe which projects exist.
 */
export function requireKey(db: Knex, scope: Scope): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) {
      res.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'missing_token' });
      return;
    }
    const key = await findKey(db, match[1]!);
    if (!key) {
      res.set('WWW-Authenticate', 'Bearer error="invalid_token"').status(401).json({ error: 'invalid_token' });
      return;
    }
    if (key.projectKey !== req.params.projectKey) {
      res.status(404).json({ error: 'not_found' });
      return;
    }
    if (!key.scopes.includes(scope)) {
      res.status(403).json({ error: 'insufficient_scope', required: scope });
      return;
    }
    req.apiKey = key;
    // Best effort; never block or fail the request on this.
    db('api_keys').where('id', key.id).update({ last_used_at: db.fn.now() }).catch(() => {});
    next();
  };
}
