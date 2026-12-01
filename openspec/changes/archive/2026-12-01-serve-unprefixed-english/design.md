## Context

Docs serves every page under a language segment (`src/routes/$lang/...`), English included, so English pages live at `/en/...` and `/` redirects to `/en/home`. rixl.com serves English unprefixed and translations under `/<lang>/` (rixlhq/landing `src/lib/locale.ts` `buildLocalizedPath`, `src/lib/sitemap-xml.ts` `localeSitemapPath`). Every helper that builds a docs URL hard-codes `/${lang}/`: the canonical in `src/routes/$lang/$.tsx`, `buildDocBreadcrumbs`, `getPageImage`, `renderLlmsIndex`, `pagePath`/`localeSitemapPath` in `src/lib/sitemap-xml.ts`, the section links in `src/lib/server/docs-loader.ts` and `src/lib/layout.shared.tsx`, `scripts/lib/prerender-pages.ts` and `plugins/vite-plugin-link-check.ts`. Only `en` exists today, but the URL helpers have to keep working when a translation is added. Which pages a translation serves and lists when it lacks some of them belongs to the `sitemap-i18n/translated-pages` change, not this one.

## Goals / Non-Goals

**Goals:** English pages and their `.md`, OG, `llms.txt` and sitemap files at unprefixed URLs; translations unchanged under `/<lang>/`; every old `/en/...` URL 301-redirects to its new URL; one helper decides the prefix.

**Non-Goals:** which pages a language's sitemap lists and which alternates it emits (layer `sitemap-i18n/translated-pages`); which languages the sitemap index lists (layer `sitemap-i18n/language-list`); `hreflang` in the page `<head>`; changing the 307 redirects of `/` and `/api`.

## Decisions

### 1. One prefix rule: `src/lib/locale-path.ts`

- **Chosen:** `localizePath(lang, path)` returns `path` for `i18n.defaultLanguage` and `/<lang><path>` otherwise; `docsPagePath(lang, slugs)` builds a page URL from it. Every URL builder (canonical, breadcrumbs, OG, `.md`, `llms.txt`, sitemap, navigation, prerender list, link check) calls it. `isTranslationLanguage`, `routeLanguage`, `pathLanguage` and `stripLanguagePrefix` answer the reverse questions.
- **Alternatives considered:** reading `page.url` from Fumadocs everywhere. Lost because the build-time code (`scripts/lib/prerender-pages.ts`, the link-check plugin) walks `content/` without the Fumadocs loader, and OG, `.md`, `llms` and sitemap URLs are not page URLs.
- **Dropped:** copying landing's `buildLocalizedPath`, which takes a full pathname and strips a prefix first; docs callers already have the language and the slugs, so the strip step was dead weight.
- **Evidence:** `src/lib/__tests__/locale-path.test.ts` (unit and property tests).

### 2. Fumadocs `hideLocale: "default-locale"`

- **Chosen:** `hideLocale: "default-locale"` in `src/lib/i18n.ts`, so `source` page URLs and page-tree URLs for English are unprefixed (`/home/...`) and translations keep `/<lang>/...`.
- **Alternatives considered:** `"always"` drops the prefix for translations too, so German and English pages would share URLs. `"never"` (the old behaviour) keeps `/en/` in the sidebar and search result URLs, which would then disagree with the canonical.
- **Dropped:** none.
- **Evidence:** `fumadocs-core` `I18nConfig.hideLocale` accepts `'always' | 'default-locale' | 'never'` (`node_modules/fumadocs-core/dist/i18n/index.d.ts`); `src/lib/__tests__/i18n.test.ts` pins it; the built sidebar and search index link `/home/...` (tasks 2.x).

### 3. Route layout: optional `{-$lang}` segment validated by `params.parse`

- **Chosen:** move the page, `.md`, OG, `llms` and index routes from `src/routes/$lang/` to `src/routes/{-$lang}/`, with a layout route `src/routes/{-$lang}/route.tsx` whose `params.parse` accepts only an absent segment or a translation language. `/home` matches with `lang` undefined (read as English by `routeLanguage`), `/de/home` with `lang: "de"`, and `/en/home` never matches a page (it is a 301 on the host, decision 4). The root `index.tsx`, `llms[.]txt.ts` and `llms-full[.]txt.ts` are deleted, as `{-$lang}` covers them. The translation sitemap stays at `src/routes/$lang/sitemap[.]xml.ts` (rejecting English), and English gets `src/routes/sitemap-en[.]xml.ts`, since `/sitemap.xml` is the index.
- **Alternatives considered:** a second copy of each route at the root (landing's `og/$.tsx` + `$lang/og/$.tsx`). Lost because the page route alone is about 250 lines of loader, head and components; two copies would drift. A rewrite at the Worker from `/home` to `/en/home`. Lost because prerendering, the client router and the canonical would all still see `/en/`.
- **Dropped:** none.
- **Evidence:** `@tanstack/router-core` skips a route whose `params.parse` returns `false` during matching (`validateParseParams` in `dist/esm/new-process-route-tree.js`); the build prerenders `/home`, `/api/...` and `/home.md` through these routes (tasks 2.x).

### 4. Old `/en/` URLs: static 301 rules in `_redirects`

- **Chosen:** `legacyPrefixRedirects("en")` (`scripts/lib/prerender-pages.ts`) writes `/en/sitemap.xml /sitemap-en.xml 301` and `/en / 301` at the top of `dist/client/_redirects`, then the existing 307 rules for `/` and `/api`, then `/en/* /:splat 301`. An exact-path rule is checked before splats only while it sits above the first splat; below one, rules apply in file order and `/en/*` would send `/en/sitemap.xml` to `/sitemap.xml`. So `createRedirectPrerenderPages` sorts splat rules last.
- **Alternatives considered:** a redirect in the Worker (`src/worker/index.ts`). Lost: the Worker only sees requests the asset binding cannot serve, and `_redirects` is already how this site answers `/` today, so one mechanism stays. A redirect route in the router. Lost: prerendering follows redirects (see `createRedirectPrerenderPages`) and a client-side redirect is not an HTTP 301 for crawlers.
- **Dropped:** one rule per page. The splat rule covers pages, `.md`, OG images and `llms` files in three lines.
- **Evidence:** `scripts/lib/__tests__/prerender-pages.test.ts`; `dist/client/_redirects`; a local `wrangler dev` run answers `/en/home/getting-started/overview` with 301 to `/home/getting-started/overview` (tasks 3.x).

### 5. OG and `.md` paths follow the page prefix

- **Chosen:** English OG images at `/og/<slugs>/image.png`, `.md` at `/<slugs>.md`; translations at `/<lang>/og/...` and `/<lang>/<slugs>.md`.
- **Alternatives considered:** keeping OG images at `/en/og/...`. Lost: the old prefix would come back as a 301 for every `og:image`, and social crawlers follow redirects unreliably. A flat `/og/<lang>/...` for all languages. Lost: it differs from landing and from the `.md` scheme.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/images.test.ts`; built `dist/client/og/home/image.png` and `dist/client/home.md` (tasks 2.x).

### 6. English sitemap at `/sitemap-en.xml`

- **Chosen:** `/sitemap-en.xml`, as on rixl.com. A sitemap may only list URLs under its own folder, so `/en/sitemap.xml` cannot list `/home`.
- **Alternatives considered:** listing English pages directly in `/sitemap.xml`. Lost: `/sitemap.xml` is the index, and an index cannot also list pages.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/sitemap-xml.test.ts`; built `dist/client/sitemap.xml` and `dist/client/sitemap-en.xml` (tasks 2.x).

### 7. Redirect routes are prerendered per language with content

- **Chosen:** `collectDocsPrerenderPages` returns `redirects`: each language's root and API index (`/`, `/api`, `/<lang>`, `/<lang>/api`) for each language found under `content/`, and `vite.config.ts` passes it to `createRedirectPrerenderPages`, which writes a 307 for each path and for its trailing-slash form.
- **Alternatives considered:** keeping the list in `vite.config.ts` from `i18n.languages`. Lost: it needed the prefix helper imported there and pushed the file past the `max-lines` cap, and a configured language without content cannot prerender its API redirect anyway.
- **Dropped:** none.
- **Evidence:** `scripts/lib/__tests__/prerender-pages.test.ts`.

### 8. Paraglide keeps its default URL pattern

- **Chosen:** no Paraglide change. Its default pattern leaves the base locale unprefixed and prefixes the rest, which is the new scheme, and `src/start.ts` only scopes `getLocale()` to the request.
- **Alternatives considered:** custom `urlPatterns` in `vite.config.ts`. Lost: they would restate the default.
- **Dropped:** none.
- **Evidence:** generated `src/paraglide/runtime.js` (`TREE_SHAKE_DEFAULT_URL_PATTERN_USED = true`); the updated comment in `vite.config.ts`.

### 9. Internal links are rewritten, not left to the redirects

- **Chosen:** every `/en/...` link under `content/` becomes `/...`, and the link check registers only the new URLs, so a Markdown link or a `Card`/`Link` `href` to `/en/` fails the build. Raw `<a href>` is not checked; `content/` has no raw anchor to `/en/` today.
- **Alternatives considered:** registering `/en/...` as valid in the link check. Lost: every click would cost a redirect and the old URLs would spread.
- **Dropped:** none.
- **Evidence:** `plugins/__tests__/vite-plugin-link-check.test.ts` ("fails on a link to the old /en/ URL of a page"); `vp run build` link check passes.

### 10. `robots.txt` keeps pointing at the sitemap index

- **Chosen:** no change to `src/routes/robots[.]txt.ts`: it names `/sitemap.xml`, the index, which now lists `/sitemap-en.xml` and each `/<lang>/sitemap.xml`.
- **Alternatives considered:** one `Sitemap:` line per language sitemap. Lost: rixl.com's `robots.txt` (rixlhq/landing `src/routes/robots[.]txt.ts`) also names only its index; the index already reaches every sitemap, and a second list in `robots.txt` would have to track the languages too.
- **Dropped:** none.
- **Evidence:** built `dist/client/robots.txt` and `dist/client/sitemap.xml`; the link check registers `/sitemap-en.xml` (`plugins/__tests__/vite-plugin-link-check.test.ts`).

## Risks / Trade-offs

- The in-flight change `add-agent-discovery` described `/{lang}/llms.txt` for every language; its proposal and spec now say English is at `/llms.txt` and `/llms-full.txt` only, and the `/en/` forms are 301s to them. Its task and design evidence still cite the old `dist/client/en/` files, as measured then.
- Adding a language takes more than a content folder: `vite.config.ts` prerenders only `/api/search/en`, and the link check reads only `content/`, so dead links in navigation code pass the build. Fallback pages (English content under `/<lang>/...`) follow `sitemap-i18n/translated-pages`: they are prerendered, left out of the sitemaps and `hreflang` alternates, and canonicalize to the unprefixed English URL; a redirect from `/<lang>/api` stays under `/<lang>/`.
- Search engines need to recrawl before they drop the `/en/` URLs; the 301s pass the signals to the new URLs.
- `_redirects` applies only on Cloudflare; `vp dev` and `vp preview` answer `/en/...` with the 404 page.
