---
purpose: Project-specific conventions for auth, migrations, boot and entry writes; load before writing routes, migrations or auth code.
date: 2026-12-14
generated-by: gdc:analyze-repo
---

# Patterns

| Pattern | Detail | Where |
|---------|--------|-------|
| Project-scoped bearer auth | `requireKey(db, scope)` per route. Missing/bad token `401`; key for another project `404` (no probing); wrong scope `403`. `last_used_at` updated best effort | `src/auth/middleware.ts` |
| Scopes and keys | Env `API_KEYS` holds `project:kind:r\|w\|rw:sha256[:label]`; only hashes stored. `syncApiKeys` runs on boot and revokes removed keys | `src/auth/keys.ts` |
| Migrations in code | Entries in the `migrations` array, never edited once published, additive only. One `CREATE TABLE IF NOT EXISTS` per table with constraints inline (MySQL DDL is not transactional) | `src/db/migrations.ts` |
| Boot lock | `withBootLock` wraps migrations and key sync in a MySQL `GET_LOCK` because preview and live boot against one database | `src/server.ts`, `src/db/migrations.ts` |
| Entry keys | `utf8mb4_bin` collation (case-sensitive); `entryKey()` rejects empty segments, control chars, trailing space, over 255 chars | `src/routes/entries.ts` |
| Concurrency | ETag is `"<id>-v<version>"`; `If-Match` / `If-None-Match: *` on writes. Creates retry on deadlock or duplicate-key with jittered backoff (`DEADLOCK_ATTEMPTS`) | `src/routes/entries.ts` |
| Errors | JSON `{ "error": "<code>" }`; 5xx logged and masked as `internal_error`; 413 becomes `entry_too_large` | `src/app.ts` |

- `createApp(db, opts)` takes its dependencies as arguments, so tests build the app without booting the server.
- Bodies are stored as UTF-8 text with their original `Content-Type`; non-UTF-8 or other charsets get `415`.
