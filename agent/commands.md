---
purpose: Build, test, run and key-generation commands, and CI behaviour; load before running commands or when CI fails.
date: 2026-12-14
generated-by: gdc:analyze-repo
---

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

Also honours `TEST_DB_HOST` and `TEST_DB_PORT` (defaults `127.0.0.1`, `3306`).

CI (`.github/workflows/deploy.yml`, test job): MySQL 8.4 service, a TLS "warm up" login (mysql2 can't fetch the RSA key on first plain login), then `npm ci`, `typecheck`, `build`, `test`. With `TEST_DB_NAME` unset the tests skip and still pass, so keep it set in CI.

Deploys and releases: see `AGENTS.md` (Deploys) and `README.md`.
