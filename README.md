# ContextY'all

A small context store for your projects. Each project gets a key/value store that agents and API consumers can read and write over HTTP: PR notes, security test results, roadmaps, conversation summaries, or any text or JSON blob.

Built for **GoDaddy Node.js Hosting**: Express + TypeScript, managed MySQL through `mysql2`/Knex, and migrations that run on boot.

## API (v1)

All endpoints take `Authorization: Bearer <api key>`. A key belongs to one project, so a key for another project gets `404`.

| Method | Path | Scope | What it does |
| --- | --- | --- | --- |
| `GET` | `/v1/projects/{project}/entries?prefix=&limit=&after=` | read | List entry metadata, sorted by key. Paginate by passing the `next` value as `after`. `limit` defaults to 100, max 1000. |
| `GET` | `/v1/projects/{project}/entries/{key}` | read | Return the stored body with its original `Content-Type`. Add `?meta=1` for a JSON envelope with version and timestamps. |
| `PUT` | `/v1/projects/{project}/entries/{key}` | write | Create (`201`) or replace (`200`) an entry. The body is stored as UTF-8 text with its `Content-Type`: bodies that are not valid UTF-8, or that declare another charset, get `415`. JSON bodies must parse. |
| `DELETE` | `/v1/projects/{project}/entries/{key}` | write | Delete an entry (`204`). |
| `GET` | `/health` | none | App and database status. |
| `GET` | `/usage` | none | The API usage reference: HTML pages on storing, reading, editing and deleting entries, keys and errors. |

Keys can contain `/` to group things, for example `prs/42`, `security/2026-12-zap`, `roadmap`. They are case-sensitive, up to 255 characters, and can't end with a space.

Every write bumps a version, returned as an `ETag` of the form `"812-v3"` (the entry's id and version, so a deleted and recreated entry never reuses an old ETag; it is also the `etag` field in JSON responses). Send `If-Match: "812-v3"` on `PUT` or `DELETE` to fail with `412` if someone else changed it first, or `If-None-Match: *` to only create (any other `If-None-Match` value gets `400`). Bodies are limited by `MAX_ENTRY_BYTES` (1 MB by default).

```bash
curl -X PUT https://<host>/v1/projects/my-app/entries/prs/42 \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"title":"Add checkout flow","status":"in review"}'

curl https://<host>/v1/projects/my-app/entries/prs/42 -H "Authorization: Bearer $KEY"
curl "https://<host>/v1/projects/my-app/entries?prefix=prs/" -H "Authorization: Bearer $KEY"
```

### Bruno collection

`bruno/` is a [Bruno](https://www.usebruno.com/) collection covering `/health` and the entries API, with **Local** (`http://localhost:3000`) and **Production** (`https://contextyall.dev`) environments. Open the `bruno` folder in Bruno as a collection.

Keys never go in the collection: the environments read them, and the project key (`CTX_PROJECT`), from `bruno/.env` (gitignored) as `{{process.env.CTX_AGENT_KEY}}` and so on. Copy `bruno/.env.example` to `bruno/.env` and fill it in, or symlink an env file that already holds the keys (`ln -s ../.env.smoke bruno/.env`). Requests send `apiKey`, which defaults to the agent key; set it to `{{consumerKey}}` in an environment to use the consumer key.

The `entries` folder is a round trip on `entryKey` (default `bruno/scratch`): create, read, read with `?meta=1`, update with `If-Match`, list by prefix, delete. Each request has tests, so it also runs from the CLI:

```bash
cd bruno && npx @usebruno/cli run -r --env Local
```

On Production the round trip writes to live data, under `entryKey`.

## API keys

There are two kinds of key, so access can be managed separately:

- `agent`: autonomous agents (Claude Code, Cursor and so on).
- `consumer`: apps, scripts and CI jobs.

Each key has `r`, `w` or `rw` permissions. Keys are configured in the `API_KEYS` environment variable, and only their SHA-256 hashes ever leave your machine:

```bash
npm run key:new -- my-app agent rw "my-app agent"
```

That prints the raw key (hand it to the caller; it is shown once) and a line like `my-app:agent:rw:<sha256>:my-app agent`. Add the line to `API_KEYS` in the hosting UI, comma-separated with any others, and restart. On boot the app creates any missing projects, adds new keys and revokes keys that were removed from the list.

## Configuration

| Variable | Set by | Notes |
| --- | --- | --- |
| `PORT` | Platform | |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Platform (managed MySQL) | |
| `DB_SSL` | You (optional) | `verify` (default): connect over TLS, check the certificate against `DB_SSL_CA` or Node's built-in CAs, and check that it names `DB_HOST` (so `DB_HOST` must be the host name on the certificate, not an IP). `required`: TLS without checking the certificate, for a database with a self-signed certificate; someone on the network path could then read the password. `off`: plain TCP, for a local database without TLS. MySQL 8 can't do a first login over plain TCP, so leave TLS on in production. |
| `DB_SSL_SERVERNAME` | You (optional) | For `DB_SSL=verify`: the host name the database's certificate is issued for, when `DB_HOST` is a different name (such as `localhost` or an IP). The certificate is checked against this name instead. Use it when boot fails with "Hostname/IP does not match certificate's altnames": set it to a name the error lists (for a `*.` wildcard, replace `*` with any single label: `*.db.example.com` matches `x.db.example.com` but not `db.example.com`). It must be a host name, not an IP. |
| `DB_SSL_CA` | You (optional) | The database's CA certificate (PEM) for `DB_SSL=verify`. `\n` is read as a newline. |
| `API_KEYS` | You, in the hosting UI | See above. Empty means every request is rejected. |
| `MAX_ENTRY_BYTES` | You (optional) | Default `1048576`. |

## Local development

Needs Node 22 and a MySQL 8 database (MariaDB works for local testing).

```bash
cp .env.example .env   # fill in DB_* and API_KEYS; see DB_SSL below for local databases
npm install
npm run dev
```

Tests run against a disposable database that they wipe:

```bash
TEST_DB_NAME=contextyall_test TEST_DB_USER=... TEST_DB_PASSWORD=... npm test
```

The app checks the database's TLS certificate by default, which a local database's self-signed certificate fails: set `DB_SSL=required` in `.env` (as `.env.example` does), or `DB_SSL=off` for a database without TLS (as many local MariaDB installs are). The tests connect with `required` by default; set `TEST_DB_SSL=off` for a database without TLS.

## Deploying to GoDaddy Node.js Hosting

The platform runs a production install, then `npm run build` (TypeScript to `dist/`), then `npm start`. Publish updates by cutting a release (see below), or with a zip upload in the Node.js Hosting UI. Keep Git sync off: the workflow's uploads are refused while it is on. Don't include `node_modules`, `dist` or `.env`.

### Releases and the Deploy workflow

Pull requests and pushes to `main` run the CI workflow (`.github/workflows/ci.yml`): typecheck, build and the tests against a throwaway MySQL. Merging a normal PR never deploys.

**Releasing.** A release is a PR from `release/x.y.z` into `main` that only bumps the version in `package.json`, with the release notes in its body between `<!-- release-notes:start -->` and `<!-- release-notes:end -->` (agents use the `release` skill to open it). Squash-merging it runs `.github/workflows/release-finalize.yml`, which checks the branch and `package.json` agree on the version, tags the merge commit `x.y.z`, creates the GitHub release `vx.y.z` from the notes, and, when the `GODADDY_AUTO_DEPLOY` repository variable is `true`, starts Deploy on the new tag. (A release created by a workflow doesn't fire GitHub's `release` event, so it starts Deploy itself.) A release a person publishes from the Releases page deploys the same way.

**Deploying.** `.github/workflows/deploy.yml` uploads a release's tagged commit to preview through the [GoDaddy Hosting API](https://developer.godaddy.com/en/docs/api-users/hosting/workflows/deploy-nodejs-app), then publishes preview to live, with the reusable workflow from [godaddy-nodejs-cicd-actions](https://github.com/DrewAPicture/godaddy-nodejs-cicd-actions). It only runs on a release tag (`x.y.z`), never on a branch, and runs CI on the tag's commit before uploading. Git sync must stay off in the hosting panel: the platform refuses zip uploads while it is on.

- **By hand**, run **Deploy** from the Actions tab and pick the release's tag under "Use workflow from". Mode `preview` uploads to preview only; check it, then run again with `publish-preview`, which publishes what is already in preview without uploading again, so the build you checked is the one that goes live (as long as nothing else has uploaded to preview in between). `preview-and-publish` does both.
- **Deploy refuses a release that isn't the latest one, or a tag that isn't on `main`,** so re-running an old release's deploy can't put it back on live by accident. To re-run a failed deploy, use "Re-run all jobs", not "Re-run failed jobs", which skips that check.
- **To roll back**, run Deploy on the older release's tag with `older-release` checked. Preview and live share one database, so the older code runs against the newer schema: check the newer releases' notes for migrations first.

Setup, once:

1. Create a GoDaddy Personal Access Token with `hosting.application:read`, `hosting.source:read`, `hosting.source:write` and `hosting.deployment:execute`.
2. Create the environment `production` (Settings, Environments). Under "Deployment branches and tags", choose "Selected branches and tags" and add only the tag rule `*.*.*`, so only runs on a release tag can read the token. If an earlier setup also allowed the `main` branch, remove it. Add the token there as the environment secret `GODADDY_PAT`.
3. Protect the release tags (Settings, Rules, Rulesets, New tag ruleset), targeting tags matching `*.*.*`, with "Restrict updates" and "Restrict deletions" on. A run uses the `deploy.yml` stored at its tag, checks included, so a tag moved to another commit would deploy that commit with whatever workflow it holds. Anyone with write access can still create a new tag, so only give write access to people you'd trust to deploy. Leave "Restrict creations" off, or add GitHub Actions as a bypass actor: `release-finalize.yml` creates each release's tag with the workflow's token, and a ruleset that restricts creation (as these steps used to suggest) makes every release PR's finalize fail with no tag or release.
4. Add the repository variables `GODADDY_APP_ID` (the app's ID) and `GODADDY_AUTO_DEPLOY` (`true` to deploy every release when its PR merges).

The app's runtime settings (`DB_*`, `API_KEYS` and the rest) stay in the hosting panel; the workflow never touches them.

Before publishing, run GoDaddy's validator from the [nodejs-hosting-agent-skill](https://github.com/godaddy/nodejs-hosting-agent-skill) on a clean checkout. It should exit `0`.

**Preview and publish share one database.** Anything you write from preview lands in live data. Migrations run on every boot, are safe to repeat, and use a MySQL lock so preview and publish booting at once is fine. Keep schema changes additive while the app is live: new columns nullable or defaulted, and renames or drops only in the release that ships code expecting them. Never edit a migration after it has been published; add a new one in `src/db/migrations.ts`.
