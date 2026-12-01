## Why

The sitemap index (`/sitemap.xml`) and the prerender list decide which per-language sitemaps exist from two different lists: the index reads `i18n.languages`, the build reads the language folders it finds under `content/` plus every language it localizes the OpenAPI pages into (`scripts/lib/prerender-pages.ts`). They agree today only because the OpenAPI loop adds every configured language. The URLs also carry no `<lastmod>`, the one sitemap hint Google reads (it ignores `<priority>` and `<changefreq>`).

## What Changes

- One exported list, `sitemapLanguages` in `src/lib/sitemap-xml.ts`, drives the index, the `/$lang/sitemap.xml` route's language check and the prerendered sitemap paths. `collectDocsPrerenderPages` no longer returns `sitemaps`.
- Every URL backed by a file under `content/` gets `<lastmod>`: the committer date of the last first-parent commit that changed the file or a file it `<include>`s, read from git at build time (`src/lib/git-last-modified.server.ts`).
- The build fails in a shallow git clone instead of emitting the clone date as every page's `<lastmod>`. CI checks out the full history (`fetch-depth: 0`).
- API reference URLs and the index entries get no `<lastmod>` (see `design.md`).

## Capabilities

### New Capabilities

- `sitemap`: which sitemaps the index lists and what date each sitemap URL carries.

### Modified Capabilities

None.

## Non-goals

- Which pages a language's sitemap lists, and their canonical and `hreflang` links (pages without a translation): a separate change.
- English URLs without the `/en` prefix: a separate change.
- `<priority>` and `<changefreq>` stay as they are.

## Acceptance

- In `dist/client`, every `<loc>` in `sitemap.xml` has its file, and every built `*/sitemap.xml` is listed in the index.
- Every `/en/...` URL in `dist/client/en/sitemap.xml` whose page is an MDX file has a `<lastmod>` equal to the newest `git log -1 --first-parent --format=%cI -- <file>` across the file and the files it includes; API reference URLs have none.
- `vp check`, `vp run knip`, `vp test` and `vp run build` pass; a build in a shallow clone fails with a message naming `fetch-depth`.

## Impact

`src/lib/sitemap-xml.ts`, `src/lib/git-last-modified.server.ts` (new), `src/routes/$lang/sitemap[.]xml.ts` (`src/routes/sitemap[.]xml.ts` is unchanged and picks up the list through `buildSitemapIndex`), `scripts/lib/prerender-pages.ts`, `vite.config.ts`, `.github/workflows/ci.yml` (full-history checkout).
