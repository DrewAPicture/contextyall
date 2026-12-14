---
purpose: Runtime connections (MySQL) and the configuration that drives them; load when touching data access or debugging connectivity.
date: 2026-12-14
generated-by: gdc:analyze-repo
---

# Integrations

```mermaid
graph LR
  Caller[Agents / API consumers] -->|Bearer key, HTTP| App[Express app]
  App -->|Knex + mysql2| DB[(Managed MySQL)]
  Host[GoDaddy platform] -->|PORT, DB_*| App
  UI[Hosting UI] -->|API_KEYS, MAX_ENTRY_BYTES| App
```

| Integration | Purpose | Client | Config | Access pattern |
|-------------|---------|--------|--------|----------------|
| MySQL 8 (managed; MariaDB for local) | Projects, API key hashes, entries | Knex over `mysql2` (`src/db/knex.ts`) | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Pooled queries per request; named lock held on one dedicated connection at boot |
| API callers | Read/write entries | HTTP, `Authorization: Bearer` | `API_KEYS` (hashes only) | `/v1/projects/{project}/entries[/{key}]`; `/health` is unauthenticated and runs `SELECT 1` |

- Preview and live share one database, so a preview boot also migrates live's schema.
- An empty `API_KEYS` is valid: the app boots but rejects every API request.
- `.env` is for local development only (`.env.example` is the template); never upload it.
