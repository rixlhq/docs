## Context

The site prefixes every page with its language (`/en/...`) and sets `fallbackLanguage: "en"` (`src/lib/i18n.ts`). Fumadocs builds each language's storage on top of the fallback language's (`createContentStorageBuilder` in `fumadocs-core`), so a language without a file for a page still gets that page, with `locale` set to the language and the English file. Only `en` is configured today, so nothing is wrong in the built site yet; the defect shows with the first translation. Sitemaps (`src/lib/sitemap-xml.ts`, `src/routes/$lang/sitemap[.]xml.ts`), the page head (`src/routes/$lang/$.tsx`) and the prerender list (`scripts/lib/prerender-pages.ts`) all take the fallback page for a translation, except the prerender list, which skips fallback MDX pages and so leaves the links to them in that language's navigation as 404s.

## Goals / Non-Goals

**Goals:** a language's sitemap and its `hreflang` alternates cover only the pages written in it; a fallback page is never presented as a translation; a partly translated language works end to end.

**Non-Goals:** see the proposal. In particular no `hreflang` in the page head, and no change to `llms.txt`, `.md` routes or search: for a translation, those keep listing fallback pages under `/<lang>/...`.

## Decisions

### D1. A fallback page is one whose file is the fallback language's

- **Chosen:** `getContentLanguage` (`src/lib/translations.ts`) compares the page's `path` with the `path` of the fallback language's page at the same slugs; when they match, the content is the fallback language's. `listTranslatedPages` keeps, per language, the pages whose content language is that language.
- **Alternatives considered:**
  - Check that `page.path` starts with `<lang>/`. It lost: the OpenAPI pages have paths like `api/...` with no language folder and belong to the default language, and the check would tie the code to the `dir` parser.
  - Compare `absolutePath`. It lost: virtual sources such as the OpenAPI pages have none.
- **Dropped:** none.
- **Evidence:** measured with `fumadocs-core` 16.19.7's `loader` on `en/a.mdx`, `en/b.mdx`, `de/a.mdx`, `api/x.mdx`: `getPages("de")` gives `/de/a` with path `de/a.mdx`, `/de/b` with path `en/b.mdx` and `/de/api/x` with path `api/x.mdx`, all with `locale: "de"`. `src/lib/__tests__/translations.test.ts` runs the same fixture.

### D2. Fallback pages get a canonical to the English page

- **Chosen:** a fallback page keeps being served under `/<lang>/...` with the reader's interface language, and its `<link rel="canonical">` and JSON-LD (`url`, `inLanguage`, breadcrumbs) name the English page, at its unprefixed URL (`/b`, layer `sitemap-i18n/unprefixed-english`).
- **Alternatives considered:**
  - `noindex`. It lost: Google's "How to specify a canonical URL" says "We don't recommend using noindex to prevent selection of a canonical page within a single site, because it will completely block the page from Search. rel="canonical" link annotations are the preferred solution."
  - A redirect to the English page. It lost: the same page says to use redirects "only when deprecating a duplicate page", and Google's "Managing multi-regional and multilingual sites" advises against automatically redirecting users from one language version to another based on their perceived language. A German reader following the German navigation would land in the English interface.
  - Not prerendering fallback pages (the state for MDX pages before this change). It lost: the language's navigation tree links every fallback page, so each link would 404; the OpenAPI pages are prerendered in every language anyway.
- **Dropped:** none.
- **Evidence:** Google's "Localized versions of your pages" says "Localized versions of a page are only considered duplicates if the main content of the page remains untranslated", so a fallback page is a duplicate of the English page and a canonical tells Google which one to keep, instead of letting it pick the `/<lang>/` copy. Quotes from developers.google.com/search/docs (consolidate-duplicate-urls, localized-versions, managing-multi-regional-sites), fetched 2026-12-01.

### D3. Prerender fallback MDX pages under each language the build covers

- **Chosen:** `collectDocsPrerenderPages` adds every default-language doc page under each other language it builds: those found in `content/`, and every configured language, which the OpenAPI pages already cover. The `.md` and OG routes follow from the page list as before.
- **Alternatives considered:** filter fallback pages out of the language's navigation tree instead. It lost: a reader would lose half the navigation, and the tree comes from Fumadocs' storage, which this change doesn't touch.
- **Dropped:** none.
- **Evidence:** `scripts/lib/__tests__/prerender-pages.test.ts`, "prerenders the default language's pages under a partly translated language" and "prerenders the default language's pages under it" (a configured language with no content yet: before, its prerendered API pages linked `/de/home` and other MDX pages that were never built).

### D4. `hreflang` only in the sitemap

- **Chosen:** keep the alternates in the sitemap only.
- **Alternatives considered:** also emit `<link rel="alternate" hreflang>` in the page head. It lost: Google's "Localized versions" page says the HTML, HTTP header and sitemap methods "are equivalent from Google's perspective", and two copies of the same list can drift.
- **Dropped:** none.
- **Evidence:** the quote above.

### D5. `x-default` only when the English page exists

- **Chosen:** add `x-default` to an entry's alternates when the default language has the page.
- **Alternatives considered:** always point `x-default` at `/en/...`. It lost: for a page only a translation has, that URL is a 404.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/sitemap-xml.test.ts`, "leaves out x-default when the default language lacks the page".

### D6. A redirect route keeps the language of the path it redirects

- **Chosen:** `createRedirectPrerenderPages` takes the target from the landed page's canonical link as before, then puts it back under the redirecting path's language when that path starts with a configured language and the target, an unprefixed English URL, does not start with it.
- **Alternatives considered:**
  - Read the target from another tag (an `og:url`, a custom meta). It lost: `og:url` is defined as the canonical URL too, and a tag only for the build adds markup every page ships.
  - Have TanStack's prerender report the final URL. It lost: its `onSuccess` gets only `page` and `html` (`@tanstack/start-plugin-core` `prerender.js`).
- **Dropped:** none.
- **Evidence:** `scripts/lib/__tests__/prerender-pages.test.ts`, "keeps a redirect in its language when it lands on a fallback page".

### D7. The link check knows the fallback pages

- **Chosen:** the build's link check (`plugins/vite-plugin-link-check.ts`) accepts `/<lang>/<page>`, its headings, `.md` and OG image for every default-language page under each other language with content, the same rule as D3.
- **Alternatives considered:** ask translators to link untranslated pages at `/en/...`. It lost: a German reader would leave the German interface, which D2 avoids.
- **Dropped:** none.
- **Evidence:** a cold reviewer's real build with `de` configured and one translated page failed with "Broken internal links found in 1 file(s)" for links to `/de/...` fallback pages. Test: `plugins/__tests__/vite-plugin-link-check.test.ts`, "accepts links to the default language's pages under a partly translated language".

### D8. A fallback page marks its content with the content's language

- **Chosen:** the page's title, description, body and table-of-contents entries carry `lang` set to the content language, and the interface strings inside them (heading-anchor and code copy buttons, banner close, video loading text, API section and response-example labels) carry `lang={getLocale()}`, the interface language; the page actions beside the title stay outside the content `lang`, and its JSON-LD breadcrumbs take the content language's titles; `<html lang>` stays the reader's interface language, since the navigation and chrome around the content are in that language. The OG image and the "edit on GitHub" link point at the content's file too.
- **Alternatives considered:** set `<html lang>` to the content language. It lost: the interface strings would then be declared in the wrong language. Put `lang` on the whole `<header>` and body without resetting the interface strings inside. It lost: a fix check's real build showed the page-action and copy buttons, which Paraglide renders in the interface language, declared as the content language.
- **Dropped:** none.
- **Evidence:** WCAG 2.2 SC 3.1.2 "Language of Parts" asks for the language of each passage in a different language to be programmatically determined; a cold reviewer's real build showed `<html lang="de">` on English content before this decision.

### D9. The "no page got a date" check runs once across every language

- **Chosen:** each per-language sitemap (`/sitemap-en.xml` and `/{lang}/sitemap.xml`, both through `localeSitemapResponse` in `src/lib/sitemap.server.ts`) dates every language's translated pages with one `dateLanguagePages` call (`src/lib/sitemap-xml.ts`), which throws only when no page in any language gets a date. `datePages` is that call for one language.
- **Alternatives considered:**
  - Run the check per language, as `datePages` did. It lost: before this change a language's pages included the dated English fallbacks; with only translated pages, a new language whose first page isn't committed yet has no date, so its sitemap failed, and because every sitemap dates every language for its alternates, so did `/en/sitemap.xml` (Devin Review on rixlhq/docs#186). The sitemap change's D8 says an uncommitted page must not fail a local build.
  - Date only the requested language and pass the other languages undated for the alternates. It lost: that language's own check would still fail for a new language with only uncommitted pages.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/sitemap-xml.test.ts`, "passes when only another language's pages have dates" (failed with `dateLanguagePages is not a function` before the change) and "fails when no page in any language gets a date".

## Risks / Trade-offs

- [Google may ignore a canonical it judges wrong] → the fallback page's main content is the English page's, the case the canonical is for; the sitemap no longer lists the fallback URL.
- [Google recommends alternates for pages that translate only the template] → the owner asked that fallback pages not be presented as translations; the canonical sends their signals to the English page instead.
- [Prerendering every page in every language multiplies build output] → only for configured languages and language folders; none besides `en` today.
- [A configured language with no translated page gets an empty `/{lang}/sitemap.xml`, which the sitemap schema doesn't allow; before this change it listed the fallback pages] → no language besides `en` is configured today; which languages get a sitemap and an index entry is the language-list change's (issue 3) job, so add a language together with its first translated page or after that change.
