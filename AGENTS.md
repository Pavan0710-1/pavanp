# PAVANP website development and release workflow

These instructions apply to all work in this repository.

## Production source

- `main` is the production branch for `https://pavanp.me`.
- Deployment state observed on 2026-11-30: GitHub Pages is configured to build from `main`; Cloudflare Workers checks observed so far are preview builds (URLs under `/previews/`). Do not assume a Cloudflare production deploy is configured from those checks alone. Verify the actual provider and live domain after each merge.
- For each requested website change, fetch the latest `origin/main` and create a dedicated working branch from it before editing. Do not base new work on an old feature branch.
- Preserve unrelated in-progress work, existing routes, projects, games, tools, accessibility features, and Cloudflare bindings/configuration. Never remove projects or change DNS as part of routine work.

## Implement and validate

- Inspect the relevant existing code and instructions before editing; prefer focused changes that fit the current architecture.
- Run the relevant tests, checks, or build validation available in the repository. If no automated test suite covers the change, run appropriate focused checks and state what was and was not verified.
- Fix failures caused by the change. Never bypass a failing check, force-push, or expose secrets.
- For Cloudflare configuration or deployment changes, preserve production settings. The repository has `previews: {}` in `wrangler.jsonc`, but that only enables preview builds; it does not prove production deployment is configured. Do not switch a preview deploy command to a production deploy command without verified Cloudflare configuration and credentials. Do not manually deploy production unless the user explicitly requests it.

## Review, merge, and deployment

- The user has authorized committing and pushing requested website changes, opening a pull request into `main`, enabling GitHub auto-merge, and production deployment after required checks pass. Do not ask for separate approval for these routine requested website improvements.
- Commit the finished change on its dedicated branch, push it, and open a pull request targeting `main` with a concise summary and validation results.
- Inspect the full pull-request check rollup. Wait until every check shown has completed successfully before enabling or invoking auto-merge; GitHub can merge immediately when no branch rules require checks. Never merge around a failed or pending check. If repository permissions, settings, or unresolved failures prevent auto-merge, leave the pull request open and report the specific blocker.
- On 2026-11-30, the repository's `allow_auto_merge` setting was false and the connected GitHub integration denied changing it. Re-check this setting before future work; if it remains disabled, do not claim GitHub auto-merge is configured.
- After merge, verify the production deployment/check for the provider that actually serves `pavanp.me`, then fetch the live domain and confirm the requested change appears. GitHub Pages builds have succeeded, but the live domain was still serving stale HTML after the welcome-banner deployment; report this as not live until verified. A preview URL, Pages build, or successful push alone is not proof that the Cloudflare-hosted custom domain updated.
- Ask the user to intervene only for permissions, security-sensitive changes, or unresolved blockers. The authorization does not cover secret disclosure, purchases, DNS changes, force-pushes, bypassing checks, or deleting existing projects.
