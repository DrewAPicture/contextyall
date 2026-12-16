# Structure

| Path | Contents |
|------|----------|
| `server.js` | Platform entry; requires `dist/server.js` |
| `src/server.ts` | Boot: config, DB, migrations + key sync under a boot lock, listen, graceful shutdown |
| `src/app.ts` | `createApp(db, opts)`: Helmet, `/`, `/health`, mounts routers, 404 and error handlers |
| `src/config.ts` | Reads env (`PORT`, `DB_*` including `DB_SSL`, `API_KEYS`, `MAX_ENTRY_BYTES`) |
| `src/routes/entries.ts` | The v1 entries API (list, get, put, delete), ETag/If-Match logic |
| `src/auth/keys.ts` | API key parsing, hashing, `syncApiKeys`, `findKey` |
| `src/auth/middleware.ts` | `requireKey(db, scope)` bearer auth scoped to `:projectKey` |
| `src/db/knex.ts`, `src/db/migrations.ts` | Knex factory; in-code migrations and the boot lock |
| `src/scripts/new-key.ts` | CLI behind `npm run key:new` |
| `test/api.test.ts` | Single integration suite for the whole API |
| `.claude/skills/review-loop/` | PR review loop skill |
| `.claude/skills/release/` | Release skill: opens the `release/x.y.z` PR |
| `.github/workflows/ci.yml` | CI: typecheck, build and tests on PRs and pushes to `main`; Deploy calls it |
| `.github/workflows/release-finalize.yml` | On a merged release PR: tags, creates the GitHub release, starts Deploy |
| `.github/workflows/deploy.yml` | Deploy a release tag: checks it, runs CI on it, then deploys |
| `bruno/` | Bruno collection for `/health` and the entries API (Local and Production environments; keys from gitignored `bruno/.env`) |

Where to add things:
- New endpoint: a router in `src/routes/`, mounted in `src/app.ts` under `/v1/projects/:projectKey`.
- New schema change: append to the `migrations` array in `src/db/migrations.ts`.
- New env var: `src/config.ts`, `.env.example` and the README Configuration table.
- New test: `test/` (matches `test/**/*.test.ts`).
