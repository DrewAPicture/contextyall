# AGENTS.md

Agent-facing context for `contextyall`, the ContextY'all app: a per-project context store with an HTTP API for agents and API consumers, hosted on GoDaddy Node.js Hosting with managed MySQL. See `README.md` for the API, configuration and local setup.

## Pull requests

- **Run every PR into `main` through the review loop** (`.claude/skills/review-loop/SKILL.md`), including PRs you open yourself. Don't wait to be asked.
- **Merge when it passes.** Once every step of the skill has passed (the step 1 checks, a clean `code-review` round on the final head, the `security-review` pass for security-sensitive PRs, bringing the head up to date with `main`, and green CI on that head), squash-merge the PR into `main` without asking. Stop and ask Drew instead for anything the skill lists under "Stop and ask Drew", or if GitHub refuses the merge.
- Never rebase or force-push. Update a branch from `main` with `git merge --no-ff origin/main` and resolve conflicts.

## Releasing

Use the `release` skill (`.claude/skills/release/SKILL.md`) to cut a release: it reads the current version from the latest `x.y.z` tag, bumps it on a `release/x.y.z` branch off `main`, and opens the release PR into `main` with the release notes in its body. Squash-merging that PR triggers `.github/workflows/release-finalize.yml`, which tags the merge commit, creates the GitHub release from those notes, and starts `.github/workflows/deploy.yml` on the new tag when the `GODADDY_AUTO_DEPLOY` repository variable is `true`. Release PRs skip the review loop. Don't merge a release PR unless Drew means to ship it.

## Deploys

- Pull requests and pushes to `main` run `.github/workflows/ci.yml` (typecheck, build, tests). Merging a normal PR never deploys.
- `.github/workflows/deploy.yml` only runs on a release tag: after each release (when `GODADDY_AUTO_DEPLOY` is `true`), or by hand from the Actions tab with a tag picked under "Use workflow from". It runs CI on the tag's commit, then deploys it through the reusable workflow in DrewAPicture/godaddy-nodejs-cicd-actions, pinned to a release SHA. It refuses a tag that isn't on `main`, or anything but the latest release unless the run's `older-release` box is checked (rollbacks). Re-run a failed deploy with "Re-run all jobs": re-running only the failed jobs skips that check. Don't run Deploy unless Drew asks.
- GoDaddy Git sync must stay off in the hosting panel (it's off as of 2026-12-12). The platform refuses zip uploads while it's on, so turning it back on breaks the workflow.
- Preview and live share one database, and migrations run on boot, so even a `preview`-only deploy migrates live's schema. Keep migrations additive (see README).

## Project Context

Reference files are in `agent/`. Read the relevant file when your task matches the trigger.

| File | Read when |
|------|-----------|
| `agent/stack.md` | Starting any task: orientation to language, framework and hosting |
| `agent/structure.md` | Finding where to add something, navigating unfamiliar directories |
| `agent/commands.md` | Before running any command; when CI fails |
| `agent/patterns.md` | Writing routes, auth, migrations or entry-write code that must follow project conventions |
| `agent/integrations.md` | Touching data access or configuration, debugging database connectivity |
