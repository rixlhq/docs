## Why

`i18n.fallbackLanguage` is `en`, so Fumadocs fills every language with the English file of each page that language doesn't have: `source.getPages("de")` returns `/de/b` with `locale: "de"` and English content. The sitemap lists those pages as German pages, the page head gives them a self canonical, and every sitemap URL names an `hreflang` alternate for every configured language whether the page exists in it or not. With a second language, search engines would read English copies under `/<lang>/...` as translations, the problem the per-language sitemaps were meant to prevent.

## What Changes

- `/{lang}/sitemap.xml` lists only the pages whose content exists in that language.
- Sitemap `hreflang` alternates name only the languages that have the page, plus `x-default` pointing at the English page when there is one.
- A fallback page (English content served under `/<lang>/...`) declares the English page as its canonical; its JSON-LD describes the English page.
- Fallback pages are prerendered under each configured language and language folder, so the links that language's navigation shows don't 404.
- A fallback page's title, description, body and table-of-contents entries carry `lang` for the language of its content; interface strings inside them keep the interface language.
- The build's link check accepts links to fallback pages.
- A prerendered redirect route keeps its language when it lands on a fallback page (`/de/api` redirects to `/de/api/...`, not the English `/api/...`).

## Capabilities

### New Capabilities

- `translated-pages`: which pages count as a language's own, and how sitemaps, canonicals and prerendering treat the others.

### Modified Capabilities

None.

## Non-goals

- Adding a second language to the site: tests use a partly translated `de` fixture.
- `hreflang` links in the page head: the sitemap carries them (design D4).
- `llms.txt`, the `.md` routes and the search index for fallback pages.
- The language list behind the sitemap index (issue 3) and unprefixed English URLs (issue 1): separate changes.

## Acceptance

- With content `en/a`, `en/b`, `de/a`, the German sitemap lists `/de/a` only, and `/b` has no `de` alternate.
- `/de/b` has a canonical link to `/b`, the unprefixed English URL; `/de/a` keeps its own.
- With only `en` configured, `dist/client/en/sitemap.xml` and every page's canonical are unchanged.
