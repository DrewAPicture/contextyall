---
name: release
description: Cut a ContextY'all release. Bumps the version on a release branch off main, writes the release notes, and opens the release PR into main; merging it tags, releases and deploys. Use when asked to cut, start or ship a release.
argument-hint: "[patch|minor|major]"
---

# Cut a release

A release is a PR from `release/x.y.z` into `main` that only bumps the version in `package.json`, with the release notes in its body. Squash-merging it is what ships it. `.github/workflows/release-finalize.yml` then:

1. checks that the branch names an `x.y.z` version and that `package.json` at the merge commit says the same,
2. tags the merge commit `x.y.z` and creates the GitHub release `vx.y.z` (tags have no `v`, release names do), using the notes between the markers in the PR body,
3. starts `.github/workflows/deploy.yml` on the new tag when the `GODADDY_AUTO_DEPLOY` repository variable is `true`, which uploads the release to preview and publishes it to live.

The latest `x.y.z` tag is the current released version. Always compute the new version from it. Before the first release there are no tags: then the current version is the one in `package.json` on `main`, and the first release bumps from it (for example `0.1.0` to `0.2.0`), because a release PR has to change the version.

Only merge the release PR when the user means to ship. "Cut a release" means open the PR and stop. "Ship it", "cut a release and merge it" and the like mean merge it too. Release PRs don't go through the review loop: they change nothing but the version.

## Steps

1. **Fetch** `main` and the tags, and find the current release:

   ```bash
   git fetch origin main --tags
   last="$(git tag -l '[0-9]*.[0-9]*.[0-9]*' --sort=-v:refname | head -1)"
   ```

2. **List what's new since `$last`.** Every change lands on `main` as a squash-merged PR, so each commit subject ends in `(#N)`:

   ```bash
   git log --oneline "$last..origin/main"
   ```

   With no tags yet (the first release), list all of `main`: `git log --oneline origin/main`. If nothing is new, say so and stop.

3. **Pick the bump.** Use the argument if it's `patch`, `minor` or `major`. Otherwise ask the user, recommending one from the list: `patch` for fixes only, `minor` for new features or behaviour, `major` only when they ask for it. Compute the new version from `$last` by semver.

4. **Branch off `main` and bump the version:**

   ```bash
   git checkout -b "release/<new-version>" origin/main
   npm version "<new-version>" --no-git-tag-version
   git add package.json package-lock.json
   git commit -m "Release <new-version>"
   git push -u origin "release/<new-version>"
   ```

   No attribution trailers in the commit.

5. **Write the release notes.** The release shows exactly what's between the markers in the PR body, so write the full notes there. GitHub's generated notes are a fine starting point (`gh api -X POST repos/DrewAPicture/contextyall/releases/generate-notes -f tag_name=<new-version> -f target_commitish=release/<new-version> -f previous_tag_name=$last --jq .body`; leave out `previous_tag_name` for the first release), but check them against step 2's list. The shape:

   ```markdown
   ## What's Changed
   * <PR title> by @<author> in https://github.com/DrewAPicture/contextyall/pull/<N>

   **Full Changelog**: https://github.com/DrewAPicture/contextyall/compare/<last>...<new-version> (first release: https://github.com/DrewAPicture/contextyall/commits/<new-version>)

   ## Deploy notes
   * <anything the deploy needs or changes>
   ```

   Add "Deploy notes" when the release has something for whoever deploys it: a startup migration (what it creates or drops, whether a rollback needs it undone), a new or changed environment variable (`DB_*`, `API_KEYS`, `MAX_ENTRY_BYTES` and the like, set in the hosting panel), a new dependency, or a `/v1` API change that callers need to know about. Leave the section out when there's nothing.

   The repo is public. Keep host names, app ids, account details and infrastructure internals out of the notes. A PR that fixed a security issue keeps its deliberately plain title; don't describe what it fixed.

6. **Open the PR into `main`** with `gh api` (it works in cloud sessions, where `gh pr create` doesn't). Title it `v<new-version> Release`. Its body is a line on what merging does, then the notes between the markers, each marker on its own line:

   ```markdown
   Bumps the version to `<new-version>`. Merging this tags `<new-version>`, creates release `v<new-version>` with the notes below and, when auto deploy is on, deploys it.

   <!-- release-notes:start -->
   <notes from step 5>
   <!-- release-notes:end -->
   ```

   ```bash
   gh api repos/DrewAPicture/contextyall/pulls \
     -f title="v<new-version> Release" -f head="release/<new-version>" -f base=main \
     -F body=@body.md --jq .html_url
   ```

   Then assign it to `DrewAPicture` (`gh api -X POST repos/DrewAPicture/contextyall/issues/<N>/assignees -f "assignees[]=DrewAPicture"`). Report the link. Stop here unless the user asked to ship.

7. **Before merging, check `main` hasn't moved** since you branched (`git fetch origin main && git log --oneline release/<new-version>..origin/main`). A squash merge would ship those commits too, so if there are any, merge `origin/main` into the release branch, add them to the notes and push.

8. **Squash-merge it** (`gh api -X PUT repos/DrewAPicture/contextyall/pulls/<N>/merge -f merge_method=squash`). Never bypass branch protection; if GitHub refuses, ask the user.

9. **Check that it shipped.** Find the runs with `gh api "repos/DrewAPicture/contextyall/actions/runs?per_page=5" --jq '.workflow_runs[] | [.name, .event, .head_branch, .status, .conclusion, .html_url] | @tsv'`. "Release - Finalize" should succeed, then "Deploy" should run on the new tag (`head_branch` is the tag) when auto deploy is on. Report the release link (`https://github.com/DrewAPicture/contextyall/releases/tag/<new-version>`) and whether the deploy succeeded. If a run failed for a reason that's since been fixed, re-run all its jobs with `gh api -X POST repos/DrewAPicture/contextyall/actions/runs/<run_id>/rerun`. Don't use `rerun-failed-jobs` on Deploy: it skips Deploy's `check` job, which makes sure the release is still the latest one.

## If something goes wrong

- **Finalize failed before creating the release** (a version mismatch, say): nothing was tagged. Fix it with a follow-up PR into `main`, or, if the release PR's version was just wrong, ask the user how to proceed. Don't create tags or releases by hand from a cloud session; the proxy refuses them.
- **Finalize failed creating the tag or release** (a permissions or ruleset error from `gh release create`): a tag ruleset on `*.*.*` probably restricts creation. Ask the user to turn off "Restrict creations" on it, or add GitHub Actions as a bypass actor (README "Deploying to GoDaddy Node.js Hosting", setup step 3), then re-run the Finalize run.
- **The release exists but Deploy didn't run or failed:** re-run the whole run (Finalize skips creating a release that already exists), or ask the user to run **Deploy** from the Actions tab with the release's tag picked under "Use workflow from".
- **Rolling back:** the user runs **Deploy** on the older release's tag with "older-release" checked. Deploy refuses to upload anything but the latest release otherwise, so re-running an old release's deploy can't put it back on live by accident. Preview and live share one database and migrations run on boot, so a rollback runs older code against the newer schema: check the newer releases' Deploy notes for migrations first.
