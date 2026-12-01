## 1. URL helpers

- [x] 1.1 `src/lib/locale-path.ts` decides the prefix: `localizePath`, `docsPagePath`, `isTranslationLanguage`, `routeLanguage`, `pathLanguage`, `stripLanguagePrefix`. Evidence: `src/lib/__tests__/locale-path.test.ts` passes (unit and property tests).
- [x] 1.2 Fumadocs `hideLocale: "default-locale"` in `src/lib/i18n.ts`. Evidence: `src/lib/__tests__/i18n.test.ts` passes; the built search index (`dist/client/api/search/en`) has `"url":"/home/account-teams/create-organization"` and no `/en/` URL.
- [x] 1.3 Canonical, JSON-LD breadcrumbs, OG URL, `llms.txt` full-text link and sitemap `<loc>`/alternates use the helpers. Evidence: `structured-data.test.ts`, `images.test.ts`, `llms-index.test.ts` and `sitemap-xml.test.ts` pass.

## 2. Routes and build

- [x] 2.1 Routes under `src/routes/{-$lang}/` with `params.parse` accepting only translations; root index and `llms` routes removed; `/sitemap-en.xml` route added. Evidence: `vp run build` prerenders `/home`, `/home.md`, `/og/home/image.png`, `/llms.txt`, `/llms-full.txt` and `/sitemap-en.xml`; `vp check` passes.
- [x] 2.2 Prerender lists (`scripts/lib/prerender-pages.ts`) and the link check (`plugins/vite-plugin-link-check.ts`) use the new URLs. Evidence: `scripts/lib/__tests__/prerender-pages.test.ts` and `plugins/__tests__/vite-plugin-link-check.test.ts` pass; the build's link check passes.
- [x] 2.3 Internal links: navigation, footer, breadcrumbs, sidebar, language switcher and every `/en/` link under `content/`. Evidence: `grep -rn '](/en/\|"/en/' content/` finds nothing; `dist/client/home/getting-started/overview.html` has no `href="/en/`.
- [x] 2.4 The build output has no `dist/client/en/`; `home.html` has an unprefixed canonical, `og:image` and breadcrumbs; `sitemap.xml` lists `/sitemap-en.xml`; `llms.txt` and the search index have no `/en/` URL. Evidence: `ls dist/client/en` fails; `home.html` has `<link rel="canonical" href="https://developers.rixl.com/home"/>` and `og:image` `https://developers.rixl.com/og/home/image.png`; `grep -c developers.rixl.com/en/ llms.txt llms-full.txt` prints 0 for both.

## 3. Old URLs

- [x] 3.1 `_redirects` carries the 301 rules from `legacyPrefixRedirects`. Evidence: `dist/client/_redirects` is `/en/sitemap.xml /sitemap-en.xml 301`, `/en / 301`, `/ /home 307`, `/api /api/analytics/dashboards/get-analytics-v1-dashboard 307`, `/en/* /:splat 301`.
- [x] 3.2 On local `wrangler dev`, `/en/...` answers 301 to the unprefixed URL and `/en/sitemap.xml` 301 to `/sitemap-en.xml`. Evidence: `vp exec wrangler dev --local` answered `/en/home/getting-started/overview` 301 → `/home/getting-started/overview`, `/en/sitemap.xml` 301 → `/sitemap-en.xml`, `/en/home.md` 301 → `/home.md`, `/en/og/home/image.png` 301 → `/og/home/image.png`, `/en` 301 → `/`, `/home` 200.
- [x] 3.3 The rollout smoke and boot checks (`.github/workflows/rollout.yml`) request the new URLs. Evidence: `grep -n developers.rixl.com/en .github/workflows/rollout.yml` finds nothing. The workflow itself only runs on `main`.

## 4. Checks

- [x] 4.1 `vp check`, `vp run knip`, `vp test` and `vp run build` pass. Evidence: `vp check` reports no errors in 125 files; `vp run knip` prints no findings; `vp test` passes 29 files and 246 tests, and the 3 files whose jsdom worker the global Vitest cannot start (`boot-recovery`, `chunk-recovery`, `-root`) pass with the repo's Vitest (`vp exec vitest run`, 59 tests); `vp run build` exits 0.
- [x] 4.2 The `static-assets` unknown-page scenario uses `/nope`, which the built site answers with the 404 page. Evidence: `wrangler dev` answered `/nope` with 404.
