# Vendored rollout and rollback scripts

Copied from `rixlhq/github-actions` (`main` at `fbb90ad`):
`.github/actions/cloudflare/{action.yml,scripts/rollout/*,scripts/rollback/*,test/*}`.

docs is a public repository, and a public repository cannot use workflows or
actions from a private one, so it keeps its own copy. `rollout.yml` and
`rollback.yml` call this action as `./.github/actions/cloudflare`.

Keep it in sync by hand, and diff against upstream before you re-copy. The
intended differences:

- `scripts/rollout/run.sh` and `test/rollout-run.test.sh`: the block marked
  `DOCS DIVERGENCE`, which checks the version's preview URL instead of sending
  the version-override header (developers.rixl.com ignores the header for HTML).
  Its first-deploy and 100% handling (the real host) matches upstream's
  `target()` as of `4973630`. Upstream now takes the preview URL as the
  `smoke-preview-subdomain` input, so the block can go at the next full
  re-copy.
- **Ahead of upstream `main`:** three fixes not yet in rixlhq/github-actions
  `main`. Re-copying these files from `main` before they merge there removes
  the fixes:
  - `scripts/rollback/resolve-target.sh`, `scripts/rollout/restore-on-abort.sh`
    and `test/resolve-target.test.sh`: Rollback stops and asks for a
    version-id when the serving version was itself put back by a restore (a
    cancelled rollout's cleanup, the rollout's own rollback or rejection, or a
    manual rollback), instead of restoring the wrong release.
  - `scripts/rollout/sentry-verdict.jq`, `scripts/rollout/sentry-gate.sh`,
    `test/sentry-verdict.test.sh` and `test/sentry-gate.test.sh`: the
    error-rate comparison is skipped, with a warning in the log, when the old
    release sent no sessions (its first release with Sentry, or a quiet
    window), instead of rolling back on any 3 errors.
  - `scripts/rollout/read-deployment.sh`, `scripts/rollout/sentry-gate.sh`,
    `test/deployment-guards.test.sh` and `test/sentry-gate.test.sh`: the
    serving version's tag is read with `wrangler versions view` (the version
    list holds only the 10 newest uploads), a missing tag warns in the log,
    and a test checks that `SENTRY_ISSUE_FILTER` reaches the issues query.

`scripts/rollout/resolve-tag.sh` is copied but not called: `rollout.yml`
resolves the tag inline.

Tests: `vp run test:actions` (every `test/*.test.sh`).
