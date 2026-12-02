## Why

English, the default language, is served at `/en/...` and `/` redirects to `/en/home`, while rixl.com serves English unprefixed and translations under `/<lang>/` (rixlhq/landing `src/lib/locale.ts`, `src/lib/sitemap-xml.ts`). The owner wants the same scheme on developers.rixl.com: canonical English pages at `/somepage`, translations at `/<lang>/somepage`, so the sitemap and canonical URLs put the English pages first.

## What Changes

- **BREAKING (URLs):** English pages, their `.md` versions, OG images, `llms.txt`/`llms-full.txt` and sitemap move from `/en/...` to unprefixed URLs: `/home`, `/home.md`, `/og/home/image.png`, `/llms.txt`, `/sitemap-en.xml`. Other languages stay under `/<lang>/`.
- Every old `/en/...` URL answers with a permanent (301) redirect to its new URL; `/en/sitemap.xml` goes to `/sitemap-en.xml`.
- Canonical links, sitemap `<loc>` and `hreflang` alternates, JSON-LD (`url`, breadcrumbs), `og:image`, the `.md` link on each page, `llms.txt` links, search results, navigation and footer links, and every internal link under `content/` use the new URLs.
- The build's link check and prerender lists use the new URLs.
- The rollout smoke and boot checks request the new URLs.

## Capabilities

### New Capabilities

- `localized-urls`: which URL each language's pages and derived files are served at, and how old `/en/...` URLs redirect.

### Modified Capabilities

- `static-assets`: the unknown-page scenario uses an unprefixed URL.

## Non-goals

- No new language and no change to which pages a sitemap lists or which alternates it emits for untranslated pages (layer `sitemap-i18n/translated-pages`), nor to which languages the sitemap index lists (layer `sitemap-i18n/language-list`).
- No `hreflang` links in the page `<head>`; alternates stay in the sitemap.
- `/` stays a temporary (307) redirect to the home page, and `/api` to the first API page, as `/` and `/en/api` are today.
- The search index URL `/api/search/<lang>` keeps its language segment.

## Acceptance

- `dist/client/home.html` exists with `<link rel="canonical" href="https://developers.rixl.com/home">`; no `dist/client/en/` directory is built.
- `/sitemap.xml` lists `/sitemap-en.xml`, which lists only unprefixed English URLs.
- On the Worker (local `wrangler dev` on `dist`), `/en/home/getting-started/overview` answers 301 with `Location: /home/getting-started/overview`, `/en/sitemap.xml` 301 to `/sitemap-en.xml`, and `/home` 200.
- `vp check`, `vp run knip`, `vp test` and `vp run build` (with its link check) pass.

## Impact

`src/lib/i18n.ts`, routes under `src/routes/`, `src/lib/{sitemap-xml,structured-data,llms-index,images,layout.shared}.ts(x)`, `src/lib/server/docs-loader.ts`, layout components, `scripts/lib/prerender-pages.ts`, `plugins/vite-plugin-link-check.ts`, `content/**`, `.github/workflows/rollout.yml`. External links to `/en/...` (rixl.com, the dashboard, search engines) keep working through the redirects.
