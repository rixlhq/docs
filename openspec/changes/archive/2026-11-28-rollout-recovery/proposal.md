## Why

During a Cloudflare gradual rollout two builds serve at once. A tab running one build can ask for a hashed chunk only the other has. Before this change, that request got the site's 404 page as `text/html` with the one-year `immutable` header from `_headers`. Measured live: `curl -I https://developers.rixl.com/assets/nope.js` returns 404, `text/html`, `cache-control: public, max-age=31536000, immutable`. The tab broke, could keep that cached answer, and nothing reported it. docs is a public repository, so it cannot call the private shared rollout workflows and needs its own copy.

## What Changes

- Hashed build output moves from `/assets/` to `/static/`. A Worker (`src/worker/index.ts`) answers a miss under either prefix with an uncached 404 instead of the not-found page.
- An inline script in `<head>` (`src/lib/boot-recovery.ts`) reloads at most twice when a startup script fails to load, then shows a message with a Reload button and sends one Sentry event tagged `boot_failure`.
- Once the app boots, `src/lib/chunk-recovery.ts` reloads once per cooldown when any chunk fails to load, the search dialog and video player imports included.
- Sentry release naming for the build (`plugins/sentry-release.ts`).
- The rollout and rollback action is vendored in `.github/actions/cloudflare`:
  - a browser boot check at 0% before any user traffic;
  - a rollback that asks for a version id when the serving version was itself put back by a restore;
  - a Sentry gate that skips the error-rate comparison when the old release has no sessions.

## Capabilities

### New Capabilities

- `static-assets`: where hashed files are served from, their caching, and what a missing one returns.
- `rollout-recovery`: what an open tab does when its startup scripts or later chunks are missing, and what reaches Sentry.
- `release-rollout`: how a new version is checked, ramped and rolled back.

### Modified Capabilities

None. `openspec/specs/` is empty.

## Non-goals

- Version affinity. Keeping one visitor on one version is a Cloudflare rule (`Cloudflare-Workers-Version-Key`), not code in this repo.
- Rolling back on boot failures. They are reported but kept out of the gate (`!boot_failure:true`) until their normal rate is known.
- Changing the shared upstream workflows. Three fixes this copy carries are not yet in rixlhq/github-actions `main`; the README lists their files.

## Acceptance

- `curl -I https://developers.rixl.com/static/nope.js` returns 404 with `Cache-Control: no-store`, and a real `/static/*` file returns `immutable`.
- A tab whose startup script is missing reloads, then shows the message. A tab that is already open reloads when a later chunk is missing.
- `vp run test:actions`, `vp test --coverage` and `vp run build` pass.

## Impact

`vite.config.ts` (output directory), `public/_headers`, `wrangler.jsonc` (`main`, `assets_navigation_has_no_effect`), `src/routes/__root.tsx`, `src/components/layout/shared/provider.tsx`, `src/components/mdx/video.tsx`, `.github/workflows/{rollout,rollback}.yml`, `.github/actions/cloudflare/`.
