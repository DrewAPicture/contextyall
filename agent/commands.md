# Commands

| Command | What it does |
|---------|--------------|
| `npm run dev` | Builds, then runs `dist/server.js` with `.env` loaded (needs MySQL) |
| `npm run build` | `tsc` from `src/` to `dist/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest; API suite is skipped unless `TEST_DB_NAME` is set |
| `npm run key:new -- <project> <agent\|consumer> <r\|w\|rw> "<label>"` | Prints a raw key and the `API_KEYS` line to add |
| `npm start` | Runs `server.js` (used by the platform) |

Tests need a disposable MySQL database that they drop and recreate:

```bash
TEST_DB_NAME=contextyall_test TEST_DB_USER=... TEST_DB_PASSWORD=... npm test
```

Also honours `TEST_DB_HOST` and `TEST_DB_PORT` (defaults `127.0.0.1`, `3306`), and `TEST_DB_SSL` (default `required`; `off` for a local database without TLS).

CI (`.github/workflows/ci.yml`, on pull requests and pushes to `main`, and called by Deploy on the release tag before every upload): MySQL 8.4 service (the tests connect over TLS like production, which is what lets caching_sha2_password logins work), then `npm ci`, `typecheck`, `build`, `test`. With `TEST_DB_NAME` unset the tests skip and still pass, so keep it set in CI.

Releases: the `release` skill opens a `release/x.y.z` PR; merging it runs `release-finalize.yml` (tag + GitHub release) and, with `GODADDY_AUTO_DEPLOY=true`, Deploy on the new tag. The latest `x.y.z` tag is the released version (before the first release there are no tags, and the release skill bumps from `package.json`). Details: `AGENTS.md` (Releasing, Deploys) and README "Deploying to GoDaddy Node.js Hosting".
