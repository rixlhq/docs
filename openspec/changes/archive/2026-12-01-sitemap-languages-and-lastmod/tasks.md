## 1. One sitemap language list

- [x] 1.1 `sitemapLanguages` drives the index, the `/$lang/sitemap.xml` 404 check and the prerender list; `collectDocsPrerenderPages` no longer returns `sitemaps`. Evidence: `src/lib/__tests__/sitemap-xml.test.ts` (15 tests pass), including "is every configured language, the default first" and "lists one sitemap per sitemap language, in order"; `scripts/lib/__tests__/prerender-pages.test.ts` (6 tests pass).
- [x] 1.2 The index and the sitemaps prerender without retries, so one that fails to render fails the build. Evidence: `scripts/lib/__tests__/prerender-pages.test.ts` "lists the index and each sitemap language's sitemap with retries off, so a failure reaches failOnError" passes; task 3.3.

## 2. lastmod

- [x] 2.1 Read the first-parent committer date of every file from git, and refuse a shallow clone. Evidence: `src/lib/__tests__/git-last-modified.test.ts` (6 `gitLastModified` tests pass), including "dates a file changed on a merged branch by the merge, not the branch commit", "dates a file whose name git would quote" and "refuses a shallow clone".
- [x] 2.2 Sitemap URLs carry `<lastmod>`, right after `<loc>` as the sitemaps.org schema orders it, when their page has a date. Evidence: `src/lib/__tests__/sitemap-xml.test.ts` "dates a page that has a last-modified date" and "leaves out lastmod for a page without one" pass; task 3.2.
- [x] 2.3 CI checks out the full history. Evidence: `.github/workflows/ci.yml` checkout step sets `fetch-depth: 0`.
- [x] 2.4 A page's date covers the files it `<include>`s. Evidence: `src/lib/__tests__/git-last-modified.test.ts` "dates a page by the newest file it includes, however deep", "resolves an include the way Fumadocs does: a #section suffix dropped, cwd from the working directory", "reads cwd only as an attribute name, not inside another attribute's value" and "keeps its own date when its includes are older, and stops at an include cycle" pass; task 3.2.
- [x] 2.5 The sitemap fails when content pages can't be dated: a content page without a file path, or no page dated. Evidence: `src/lib/__tests__/sitemap-xml.test.ts` "dates content pages by their file and leaves generated pages undated", "fails on a content page without a file path", "dates a page by its file whatever its source key" and "fails when no page gets a date" pass.

## 3. Build output

- [x] 3.1 `vp check`, `vp run knip`, `vp test` and `vp run build` pass. Evidence: `vp check` "All 358 files are correctly formatted" and "Found no warnings, lint errors, or type errors in 125 files"; `vp run knip` exit 0 with no findings; `vp test` 30 files, 304 tests pass; `vp run build` exit 0.
- [x] 3.2 In `dist/client`, the index lists exactly the built sitemaps, each MDX page's `<lastmod>` matches the newest `git log -1 --first-parent --format=%cI -- <file>` across the page's file and the files it includes, and no API URL has one. Evidence: `sitemap.xml` lists only `en/sitemap.xml`, the one `*/sitemap.xml` built, with no `<lastmod>`; `en/sitemap.xml` has 329 URLs: all 96 MDX pages match git (the 3 `includes/*-contact-cards` pages carry 2026-11-24T18:45:50Z from `company-info.mdx`), none of the 233 `/en/api/` URLs has a `<lastmod>`.
- [x] 3.3 A build in a `git clone --depth 1` checkout fails with the `fetch-depth` message. Evidence: `vp run build` exited 1 with "Sitemap dates need the full git history: this clone is shallow (check out with fetch-depth: 0)." and "Failed to fetch /en/sitemap.xml: Internal Server Error". Before task 1.2, the same build exited 0 without `dist/client/en/sitemap.xml`.
