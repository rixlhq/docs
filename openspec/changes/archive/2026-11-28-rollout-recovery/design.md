## Context

developers.rixl.com is a static prerender deployed to the Worker `rixl-docs` with Cloudflare gradual deployments, so two builds can serve at once. The repository is public, so it cannot call the private rollout workflows in rixlhq/github-actions; it carries a copy (`.github/actions/cloudflare/README.md` records the base and the differences).

## Goals / Non-Goals

**Goals:** a tab that hits a missing chunk recovers on its own and never caches the failure. A version that does not boot never gets traffic. A rollback never silently picks the wrong release.

**Non-Goals:** version affinity (a Cloudflare rule); rolling back on boot failures (reported only, until their rate is known).

## Decisions

### D1. Missing hashed files: a Worker that returns 404 no-store on asset misses

- **Chosen:** `main: src/worker/index.ts` runs only on asset misses (no `run_worker_first`). It answers `/static/*` and `/assets/*` with 404 `no-store` and delegates every other miss to the assets binding. `assets_navigation_has_no_effect` sends navigation misses to it too.
- **Alternatives:**
  - Keep the not-found page for chunks. It lost because `_headers` marks the paths immutable, so the failure would be cached for a year.
  - `run_worker_first` for every request. It lost because it adds a Worker call to every asset hit.
- **Dropped:** none.
- **Evidence:** `src/worker/__tests__/assets-miss.test.ts`; `wrangler dev`, where `/static/nope.js` returns 404 `no-store`; live today, `/assets/nope.js` returns 404 `text/html` with `immutable`.

### D2. /static instead of /assets

- **Chosen:** a new prefix for hashed output.
- **Alternatives:** keep `/assets`. It lost because browsers may already hold year-long cached 404 pages under the old prefix (see D1's live measurement), so a clean prefix avoids reusing them.
- **Dropped:** none.
- **Evidence:** `vite.config.ts` `build.assetsDir`; `public/_headers`.

### D3. Boot recovery is an inline script, serialized from tested code

- **Chosen:** `installBootRecovery` and `reportBootFailure` are serialized with `Function.prototype.toString` into the first `<head>` script. Up to two reloads, then a message and one Sentry envelope sent with `sendBeacon`.
- **Alternatives:** recovery inside the bundle. It lost because that is the bundle that failed to load.
- **Dropped:** a helper outside the serialized function, for the URL scrub. The serialized copy had no access to it. The scrub is inline now, and `boot-recovery.test.ts` runs the serialized copy in a fresh VM context to catch this.
- **Evidence:** `src/lib/__tests__/boot-recovery.test.ts`; `src/routes/__tests__/root.test.tsx` (the script comes first).

### D4. After boot, every chunk failure reloads, at most once per cooldown

- **Chosen:**
  - `startChunkRecovery` reloads on every `vite:preloadError`, module imports included.
  - `reloadOnMissingModule` wraps the `React.lazy` importers (search dialog, video). While a reload is pending (`window.__chunkReloadPending`), they never settle, so no error screen renders before it lands.
- **Alternatives:**
  - One owner per failure: TanStack for routes, the wrapper for lazy components, `startChunkRecovery` for stylesheets. It lost because page content is imported by fumadocs (`docs.getPage(...).preload()`), which no owner covers. A fresh-eyes review measured a blank page with no reload.
  - `preventDefault` on the event. It lost because Vite then resolves the import to `undefined`, and the caller crashes before the reload.
- **Dropped:** the one-owner design, for the reason above.
- **Evidence:** `src/lib/__tests__/chunk-recovery.test.ts` ("reloads for a failed module import too", "waits for a reload already under way"); `src/components/__tests__/lazy-chunk-recovery.test.ts`.

### D5. Rollback refuses after any restore unless given a version

- **Chosen:** `resolve-target.sh` exits with an error when the serving deployment's `workers/message` marks a restore (`cleanup after aborted run`, `rollback …`, `rejected …`, `manual rollback to …`) and no `version-id` was given.
- **Alternatives:**
  - Pick "the version before the one serving". It lost because, after a restore, that skips the good release, or rolls forward to the version just rolled away from.
  - Match only the cleanup message. It lost because a fresh-eyes review measured the wrong target after an automatic rollback.
- **Dropped:** the cleanup-only guard, replaced by this one.
- **Evidence:** `test/resolve-target.test.sh` reads the messages from the scripts that write them. The live `wrangler deployments status --json` output carries `annotations["workers/message"]`.

### D6. No error-rate comparison without a baseline

- **Chosen:** `sentry-verdict.jq` compares rates only when the old release has sessions.
- **Alternatives:** always compare. It lost because the first release with Sentry would then roll back on any three errors.
- **Dropped:** none.
- **Evidence:** `test/sentry-verdict.test.sh`.

## Risks / Trade-offs

- [A route can reload twice: TanStack and chunk recovery both call `location.reload()`] → a second call while a navigation is pending changes nothing (inferred, not measured).
- [Boot failures never roll a version back] → they are tagged and reported. Watch the `boot_failure` issues during a ramp.
- [Three fixes in this copy are not yet in rixlhq/github-actions `main`] → the README lists the files to keep when re-copying.
