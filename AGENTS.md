# AGENTS.md

Agent-facing context for `contextyall`, the ContextY'all app: a per-project context store with an HTTP API for agents and API consumers, hosted on GoDaddy Node.js Hosting with managed MySQL. See `README.md` for the API, configuration and local setup.

## Pull requests

- **Run every PR into `main` through the review loop** (`.claude/skills/review-loop/SKILL.md`), including PRs you open yourself. Don't wait to be asked.
- **Merge when it passes.** Once every step of the skill has passed (the step 1 checks, a clean `code-review` round on the final head, the `security-review` pass for security-sensitive PRs, bringing the head up to date with `main`, and green CI on that head), squash-merge the PR into `main` without asking. Stop and ask Drew instead for anything the skill lists under "Stop and ask Drew", or if GitHub refuses the merge.
- Never rebase or force-push. Update a branch from `main` with `git merge --no-ff origin/main` and resolve conflicts.

## Deploys

- `.github/workflows/deploy.yml` deploys through the reusable workflow in DrewAPicture/godaddy-nodejs-cicd-actions, pinned to a release SHA. Pull requests and pushes to `main` run `.github/workflows/ci.yml` (typecheck, build, tests), which Deploy also calls before deploying. Merging never deploys. Publishing a GitHub release (tag `X.Y.Z` on `main`) deploys it to live when the `GODADDY_AUTO_DEPLOY` repository variable is `true`. Don't publish releases or run Deploy unless Drew asks.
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
