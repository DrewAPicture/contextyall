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

Keys can contain `/` to group things, for example `prs/42`, `security/2026-12-zap`, `roadmap`. They are case-sensitive, up to 255 characters, and can't end with a space.

Every write bumps a version, returned as an `ETag` of the form `"812-v3"` (the entry's id and version, so a deleted and recreated entry never reuses an old ETag; it is also the `etag` field in JSON responses). Send `If-Match: "812-v3"` on `PUT` or `DELETE` to fail with `412` if someone else changed it first, or `If-None-Match: *` to only create (any other `If-None-Match` value gets `400`). Bodies are limited by `MAX_ENTRY_BYTES` (1 MB by default).

```bash
curl -X PUT https://<host>/v1/projects/my-app/entries/prs/42 \
  -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" \
  -d '{"title":"Add checkout flow","status":"in review"}'

curl https://<host>/v1/projects/my-app/entries/prs/42 -H "Authorization: Bearer $KEY"
curl "https://<host>/v1/projects/my-app/entries?prefix=prs/" -H "Authorization: Bearer $KEY"
```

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
| `API_KEYS` | You, in the hosting UI | See above. Empty means every request is rejected. |
| `MAX_ENTRY_BYTES` | You (optional) | Default `1048576`. |

## Local development

Needs Node 22 and a MySQL 8 database (MariaDB works for local testing).

```bash
cp .env.example .env   # fill in DB_* and API_KEYS
npm install
npm run dev
```

Tests run against a disposable database that they wipe:

```bash
TEST_DB_NAME=contextyall_test TEST_DB_USER=... TEST_DB_PASSWORD=... npm test
```

## Deploying to GoDaddy Node.js Hosting

The platform runs a production install, then `npm run build` (TypeScript to `dist/`), then `npm start`. Publish updates with the Deploy workflow below, or with a zip upload in the Node.js Hosting UI. Keep Git sync off: the workflow's uploads are refused while it is on. Don't include `node_modules`, `dist` or `.env`.

### The Deploy workflow

`.github/workflows/deploy.yml` deploys with the reusable workflow from [godaddy-nodejs-cicd-actions](https://github.com/DrewAPicture/godaddy-nodejs-cicd-actions). Every run tests first against a throwaway MySQL, and a deploy uploads a zip of the tested commit to preview, then publishes it to live. Git sync must stay off in the hosting panel: the platform refuses zip uploads while it is on.

- **Pull requests and pushes to `main`** run the CI workflow (`.github/workflows/ci.yml`): typecheck, build and the tests against a throwaway MySQL. Merging never deploys. Deploy calls the same CI workflow before every deploy.
- **Publishing a GitHub release** deploys it when the `GODADDY_AUTO_DEPLOY` repository variable is `true`. Tag releases `X.Y.Z` (no `v`) on `main`, for example from Releases, "Draft a new release", with generated notes. The run tests the tag's commit and refuses to deploy unless the release is the repository's latest and its commit is on `main`, so an older release can't go back on live. The check reads GitHub's latest-release flag, so leave "Set as the latest release" ticked when publishing: a release published without it fails the check and doesn't deploy. Prereleases don't trigger it; promoting one to a full release does. The first release has to be tagged on a commit that includes this workflow. With the variable off a release only runs the tests and the latest-release check.
- **By hand** (Actions, Deploy, Run workflow) it tests `main`'s tip, then follows the mode you pick: `preview` uploads to preview only, `publish-preview` publishes what is already in preview, and `preview-and-publish` does both. If `main` moves on while a run is going, its upload is refused rather than putting an older commit back; run it again.
- **`publish-preview` publishes whatever preview holds**, including a zip uploaded by hand. CI still tests `main`, but that isn't what gets published. A green run doesn't mean the published code was tested.
- **Deploys queue one at a time, and GitHub keeps only the newest waiting one.** A deploy that is waiting is cancelled when another run queues behind it, and live stays where it was. If a release's deploy shows as cancelled, re-run that release's whole workflow (it deploys the tag's commit, and only while it is still the latest release), or publish a new release. Don't recover with a manual `preview-and-publish`: that deploys `main`'s current tip, including anything merged since the tag.
- **Don't re-run an old release's failed deploy job on its own** after a newer release has shipped: the latest-release check runs in the `check-release` job, so re-running only the deploy job skips it. Re-run the whole workflow instead, which fails the check.
- **If `production` requires reviewers, reject an older release's waiting deploy** once a newer release has shipped. The latest-release check ran in the `check-release` job before the deploy job started waiting for approval, so approving the old one later puts its older commit back on live.
- **Mixing manual and release deploys can roll live back.** A manual deploy ships `main`'s tip, which can be newer than the latest release. Re-running the latest release's workflow after that puts the release's older commit back on live (the checks only ask whether it's the latest release and on `main`), and it then runs against a schema the newer code may already have migrated. After a manual deploy of `main`'s tip, publish a new release rather than re-running the old one.

Setup, once:

1. Create a GoDaddy Personal Access Token with `hosting.application:read`, `hosting.source:read`, `hosting.source:write` and `hosting.deployment:execute`.
2. Create a `production` environment in the repository settings. Under deployment branches and tags, allow the `main` branch and the release tag pattern (for example `*.*.*`), and add the token as the environment secret `GODADDY_PAT`. The tag rule lets any run from a matching tag read the token, and that run's workflow comes from the tag's commit, so the release checks in `deploy.yml` don't protect it. Add a tag ruleset (Settings, Rules, Rulesets) that restricts who can create, update and delete tags matching the release pattern, or require reviewers on the `production` environment. An existing `production` environment that only allows `main` must be updated before the first release, or the release's deploy job is refused.
3. Add the repository variables `GODADDY_APP_ID` (the app's ID) and `GODADDY_AUTO_DEPLOY` (`true` to deploy each published release).

The app's runtime settings (`DB_*`, `API_KEYS` and the rest) stay in the hosting panel; the workflow never touches them.

Before publishing, run GoDaddy's validator from the [nodejs-hosting-agent-skill](https://github.com/godaddy/nodejs-hosting-agent-skill) on a clean checkout. It should exit `0`.

**Preview and publish share one database.** Anything you write from preview lands in live data. Migrations run on every boot, are safe to repeat, and use a MySQL lock so preview and publish booting at once is fine. Keep schema changes additive while the app is live: new columns nullable or defaulted, and renames or drops only in the release that ships code expecting them. Never edit a migration after it has been published; add a new one in `src/db/migrations.ts`.
