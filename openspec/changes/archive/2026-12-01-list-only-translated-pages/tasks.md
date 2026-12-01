## 1. Fallback detection

- [x] 1.1 `getContentLanguage` and `listTranslatedPages` in `src/lib/translations.ts`. Test: `src/lib/__tests__/translations.test.ts`. Evidence: 5 tests pass.

## 2. Sitemaps

- [x] 2.1 Per-language sitemap lists only translated pages; alternates only for languages with the page; `x-default` only when English has it. Test: `src/lib/__tests__/sitemap-xml.test.ts`. Evidence: 10 tests pass, incl. "links a translation to its original and x-default" and "leaves out x-default when the default language lacks the page".
- [x] 2.2 `/{lang}/sitemap.xml` uses `listTranslatedPages`. Check: `vp run build`, then `dist/client/en/sitemap.xml`. Evidence: `en/sitemap.xml` byte-identical to `main` (329 URLs); scratch `de` build: `de/sitemap.xml` lists only the translated page.

## 3. Page head

- [x] 3.1 The loader returns the content language; the head builds the canonical and JSON-LD from it. Check: `vp run build`, canonical in `dist/client/en/home.html` and an API page. Evidence: 0 canonical and 0 JSON-LD differences against `main` over 330 HTML files; scratch `de` build: fallback `de/home/dashboard/guide` has canonical `/en/home/dashboard/guide`, English breadcrumbs, `og:image` `/en/og/...`.

## 4. Prerendering

- [x] 4.1 Fallback MDX pages prerendered under each language the build covers. Test: `scripts/lib/__tests__/prerender-pages.test.ts`. Evidence: "prerenders the default language's pages under a partly translated language" and "prerenders the default language's pages under it" pass.
- [x] 4.2 Redirect routes keep their language. Test: `scripts/lib/__tests__/prerender-pages.test.ts`. Evidence: "keeps a redirect in its language when it lands on a fallback page" passes; scratch `de` build `_redirects`: `/de/api /de/api/analytics/dashboards/get-analytics-v1-dashboard 307`.
- [x] 4.3 The link check accepts links to fallback pages. Test: `plugins/__tests__/vite-plugin-link-check.test.ts`. Evidence: "accepts links to the default language's pages under a partly translated language" passes; scratch `de` build with `/de/...` links to English-only pages exits 0.
- [x] 4.4 Fallback content carries its own `lang`. Check: a scratch build with `de` configured and one translated page. Evidence: scratch `de` build: fallback title, description, body, TOC entries and the TOC popover's active heading have `lang="en"`; copy buttons and API labels inside the body have `lang="de"`; translated page keeps `lang="de"`.

## 5. Checks

- [x] 5.1 `vp check`, `vp run knip`, `vp test`, `vp run build` pass. Evidence: `vp check` pass (357 files formatted, 125 lint/type clean); `vp run knip` no findings; `vp test` 30 files, 297 tests pass; `vp run build` exit 0.
