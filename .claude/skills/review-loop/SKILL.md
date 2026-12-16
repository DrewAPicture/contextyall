---
name: review-loop
description: Run a ContextY'all PR through the review loop (contextyall only). Each round uses the code-review skill, then fixes important findings, and rounds repeat until one comes back clean. Then merge. Use on every PR into main, and when asked to "run it through the review loop" or to review, fix and merge a contextyall PR.
---

# The review loop

Adapted from the review loop Drew uses in other projects. `AGENTS.md` makes this loop the default for every PR into `main`, so opening a PR, or Drew saying "run it through the review loop", also approves the merge at the end. Nothing else needs asking, except the items under "Stop and ask Drew" (which include red CI on `main`, the round limit and a refused merge).

The loop is for PRs into `main` only. Release PRs (`release/x.y.z`, made by the `release` skill) are out of scope too: they only bump the version, and merging one ships it, so only merge one when Drew means to ship.

## Steps

1. **Start from a working PR.** CI (`.github/workflows/ci.yml`) runs typecheck, build and the tests on every PR, and must be green on the head before merging. Run the checks below by hand too, before pushing:
   - `npm ci` if `package.json` or `package-lock.json` changed.
   - `npm run typecheck` (and `npm run build` if `tsconfig.json`, `server.js` or the `build`/`start` scripts changed).
   - `npm test`. The integration tests skip silently unless `TEST_DB_NAME` is set, so always run them against a disposable MySQL 8 or MariaDB database (they drop and recreate every table): `TEST_DB_NAME=contextyall_test TEST_DB_USER=... TEST_DB_PASSWORD=... npm test`. In a cloud container, install MariaDB locally if there's no database. A run where the suite skipped doesn't count as passing.
   - If `package.json`, `package-lock.json`, `tsconfig.json`, `server.js` or the `build`/`start` scripts changed, run GoDaddy's validator (see the README section "Deploying to GoDaddy Node.js Hosting") on a clean checkout of the head. It should exit `0`.
   - If routes, auth, config, `src/app.ts`, `src/server.ts` or `server.js` changed, run the app and curl it. Use a `.env` from `.env.example` with `DB_*` pointing at a local, disposable database, never the hosted one: boot runs the PR's migrations and revokes every key missing from `API_KEYS`. `.env` doesn't override variables already set in the shell, so check `env | grep -E '^(DB_|API_KEYS)'` first and unset any it shows. Keys are only read at startup, so mint them first: `npm run key:new -- <project> agent rw` (the main key), `npm run key:new -- <project> consumer r` (read-only) and `npm run key:new -- <other-project> agent rw` (another project). Put all three lines in `API_KEYS`, comma-separated, then start the app with `npm run dev` and hit the changed endpoints with `curl -H "Authorization: Bearer <key>"`. Check the failure paths too: no token (401), the other project's key (404), the read-only key on a write (403).
   - Say which checks couldn't run instead of skipping silently.
2. **Each round runs in a subagent.** Give it the PR number, the branch, what the PR does and these rules. It runs `git fetch origin main` and then the `code-review` skill at level `high` on the diff against `origin/main` (`git diff origin/main...HEAD`), never a possibly stale local `main`.
3. **The same subagent fixes every `important` finding.** (`code-review` rates findings `important`, `nit` or `pre_existing`.) It checks that each one is real, fixes it, re-runs the checks from step 1 on what it touched, then commits and pushes to the PR branch. It reports the findings and the fixes, lists the `nit` findings without fixing them, lists every `pre_existing` finding (not fixed in this PR, but carried into the final report so Drew can decide), and gives the pushed SHA, or says nothing changed.
4. **Start a new round on the new head.** The loop ends when a round on the final commit finds nothing `important`, and, for security-sensitive PRs, the step 5 pass has already run with no fixes pending. A round that pushed fixes never counts as the clean round.
5. **Security-sensitive PRs also get one `security-review` pass.** That means PRs touching API key auth or hashing (`src/auth/`, `src/scripts/new-key.ts`, the `API_KEYS` format or boot-time key sync in `src/server.ts`), project scoping in routes (`src/routes/`, anything that decides which project a request may read or write), SQL or migrations (`src/db/`), request parsing, body limits or headers (`src/app.ts`, `helmet`, `MAX_ENTRY_BYTES`), config and anything that reads secrets from env (`src/config.ts`), or any future admin UI that renders stored entries. Run it before the final clean round, not after it. Real findings from it get fixed the same way, and any fix it pushes starts a new `code-review` round on the new head: no commit merges without a clean round on it. If a later `code-review` fix touches any of these security-sensitive paths, the `security-review` pass runs again on the new head before the final clean round.
6. **Stop after 8 rounds.** If round 8 still finds important issues, stop and ask Drew, with the open findings.
7. **Bring the final head up to date.** Run `git fetch origin main` first, then check whether `origin/main` has moved. If it has, merge it into the branch with `git merge --no-ff origin/main`, resolve any conflicts and re-run the step 1 checks. If they fail, fix them the same way as a finding. Never rebase or force-push. Because no commit merges without a clean round on it, a merge of `main` always gets another review round on the merged head, and the `security-review` pass runs again first if the merge or its conflict resolution touched any step 5 path. Repeat this step until a clean round lands on a head that is up to date with `origin/main`.
8. **Squash-merge the PR into `main`** once CI is green on the final head. If GitHub refuses the merge (for example, a required review on `main`), stop and ask Drew. Never use `gh pr merge --admin` or otherwise bypass branch protection without his explicit OK. Then tell Drew the number of rounds, the important fixes in plain words, and any nits left open.

## Stop and ask Drew

- **CI is red on `main`.** If the CI run for a merge you made fails, tell Drew with the run link and don't merge more PRs on top of it until he answers (see "Deploys").
- **Round 8 still has important findings** (step 6), or **GitHub refuses the merge** (step 8).
- **A security finding whose fix is a judgement call.** Fix it yourself only when the fix is clearly right.
- **A fix that would change product behaviour**, such as what a key kind or scope is allowed to do, whether another project's key gets `404`, how entries are stored or versioned, or the `ETag`/`If-Match` semantics. Put the choice to Drew instead of deciding.
- **The `/v1` API contract.** Agents and scripts in other projects call it. A change that would break an existing caller (renamed or removed routes, fields, status codes or headers) needs Drew's OK. Additive changes are fine.
- **Migrations.** Preview and publish share one database and migrations run on every boot. Never edit or reorder a migration that is already on `main`, and keep new ones additive (new columns nullable or defaulted). A fix that needs a rename, a drop or a change to an existing migration goes to Drew with a plan.
- **Changes to the review rules themselves.** A PR that edits `AGENTS.md`, `CLAUDE.md` or anything under `.claude/` needs Drew's explicit OK before merging.
- **Deploy and hosting config.** Edits to the `build`/`start` scripts, `engines`, `.npmrc`, `server.js`, any GitHub Actions workflow, or the env vars the platform sets need Drew's explicit OK, even mid-loop.

## Deploys

Every push to `main` runs CI (`.github/workflows/ci.yml`) and nothing else: merging a normal PR never deploys. Deploys happen when a release PR merges (and the `GODADDY_AUTO_DEPLOY` repository variable is `true`) or Drew runs Deploy by hand on a release tag (see "Releasing" and "Deploys" in `AGENTS.md`). Don't cut releases or run Deploy as part of the loop.

- The next release ships everything merged since the last one, and preview and live share one database with migrations running on boot, so hold to the migration rules above strictly.
- After the merge, check the CI run for the merge commit if you can. Report its result, or say you couldn't see it.
- Say in the final report that the merge doesn't deploy until the next release.

## Reporting

- **Progress:** keep the thread checklist current with the round count and the important fixes so far, for example "Review-and-fix loop on PR #20 (round 3 running, 4 important fixes so far)".
- **Manual checks:** if a fix needs checking against the live app or real managed MySQL after the next deploy, list it in the final report.

## Past runs

| PR | What | Rounds | Important fixes |
| --- | --- | --- | --- |
