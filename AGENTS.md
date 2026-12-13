# AGENTS.md

Agent-facing context for `contextyall`, the ContextY'all app: a per-project context store with an HTTP API for agents and API consumers, hosted on GoDaddy Node.js Hosting with managed MySQL. See `README.md` for the API, configuration and local setup.

## Pull requests

- **Run every PR into `main` through the review loop** (`.claude/skills/review-loop/SKILL.md`), including PRs you open yourself. Don't wait to be asked.
- **Merge when it passes.** Once every step of the skill has passed (the step 1 checks, a clean `code-review` round on the final head, the `security-review` pass for security-sensitive PRs, and bringing the head up to date with `main`), squash-merge the PR into `main` without asking. Stop and ask Drew instead for anything the skill lists under "Stop and ask Drew", or if GitHub refuses the merge.
- Never rebase or force-push. Update a branch from `main` with `git merge --no-ff origin/main` and resolve conflicts.

## Deploys

- Whether GoDaddy Git sync deploys from `main`: not yet recorded. Until it is, the review loop stops and asks Drew before merging.
