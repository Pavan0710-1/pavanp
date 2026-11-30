# PAVANP website development and release workflow

These instructions apply to all work in this repository.

## Production source and hosting

- `main` is the production branch for `https://pavanp.me`.
- GitHub reports auto-merge enabled and this connection has repository admin permission (verified 2026-11-30).
- Hosting observations from 2026-11-30: `pavanp.me` returns Cloudflare edge/cache headers. GitHub Pages is configured as a legacy build from `main` at `/`, but its Pages configuration has no custom domain. `pavanp.vercel.app` also serves the site, and its deployment check runs on pull requests. All three endpoints returned identical HTML during inspection. Cloudflare Worker checks observed so far point to preview builds. The Cloudflare edge is confirmed; the origin provider behind it is not conclusively identifiable from available access. Do not change hosting, routes, DNS, or cache configuration based on assumptions.
- For each requested website change, fetch the latest `origin/main` and create a dedicated branch from it before editing. Do not base new work on an old feature branch.
- Preserve existing routes, projects, games, tools, accessibility features, and Cloudflare bindings/configuration. Never remove projects or change DNS as part of routine work.

## Implement and validate

- Inspect the relevant existing code and instructions before editing; prefer focused changes that fit the current architecture.
- Run relevant tests, checks, or build validation available in the repository. If no automated test suite covers the change, run focused checks and state what was and was not verified.
- Fix failures caused by the change. Never bypass a failing check, force-push, or expose secrets.
- For Cloudflare configuration or deployment changes, preserve production settings. `previews: {}` in `wrangler.jsonc` enables preview configuration; it does not prove production deployment is configured. Do not change a preview deploy command to production or manually deploy unless the user explicitly requests it and the production configuration is verified.

## Pull requests, merging, and deployment

- The user has authorized committing and pushing requested website changes, opening a PR into `main`, auto-merging after checks pass, and production deployment. Do not ask for separate approval for these routine requested changes.
- Commit finished work on its dedicated branch, push it, and open a PR targeting `main` with a concise summary and validation results.
- Inspect the PR check rollup. Wait until every check shown has completed successfully before invoking auto-merge. Although repository auto-merge is enabled, GitHub can merge immediately when no required-check rule exists; never invoke it while any check is pending or failing.
- Branch protection could not be read through the current GitHub integration (403); the repository rulesets endpoint returned an empty list. Do not claim that specific required checks are enforced. If branch-rule access becomes available, verify required checks and configure them to match stable PR checks without weakening existing protection.
- After merge, wait for the main-branch deployment check, then fetch `https://pavanp.me` and verify the requested change is visible. Cloudflare cache headers alone do not identify the origin. Do not claim production success from a preview, PR checks, or a Pages/Vercel deployment alone.
- If hosting provider, required checks, auto-merge, or production deployment cannot be verified or configured with available permissions, complete all unaffected work and report the exact blocker. Ask the user to intervene only for permissions, security-sensitive changes, or unresolved blockers.
- The authorization does not cover secret disclosure, purchases, DNS changes, force-pushes, bypassing failed checks, or deleting existing projects.
