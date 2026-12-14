---
purpose: Language, framework and key dependencies; load for orientation at the start of any task.
date: 2026-12-14
generated-by: gdc:analyze-repo
---

# Stack

| Item | Value | Source |
|------|-------|--------|
| Language | TypeScript 5.9, strict, CommonJS output (`module: node16`) | `tsconfig.json` |
| Runtime | Node >= 22 | `package.json` engines |
| Framework | Express 5 + Helmet 9 | `src/app.ts` |
| Data access | Knex 3 over `mysql2`, MySQL 8 (managed on GoDaddy) | `src/db/knex.ts` |
| Tests | Vitest 5 + Supertest, integration tests against a real MySQL | `test/api.test.ts` |
| Architecture | Single service: HTTP API for a per-project key/value entry store | `README.md` |
| Hosting | GoDaddy Node.js Hosting; platform runs install, `npm run build`, `npm start` | `server.js` |

- `server.js` is only the platform entry point; it requires the compiled `dist/server.js`.
- Source is compiled from `src/` only (`rootDir: src`); `test/` is not covered by `tsc` (Vitest transpiles it).
- No linter or formatter is configured.
- `typescript` and `@types/*` are in `dependencies` because the platform builds after a production install.
