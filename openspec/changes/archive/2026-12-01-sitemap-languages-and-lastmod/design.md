## Context

`/sitemap.xml` is an index of per-language sitemaps (`/en/sitemap.xml`), added by #183 as a port of rixlhq/landing's `src/lib/sitemap-xml.ts`. The site is a static prerender: the server routes run only inside `vp build` (and `vp dev`), in Node, from the repository checkout. The deployed Worker (`src/worker/index.ts`) only serves `dist/client` and never runs them. `en` is the only configured language (`src/lib/i18n.ts`).

## Goals / Non-Goals

**Goals:** one list decides which per-language sitemaps exist; sitemap URLs carry a `<lastmod>` that is true for the page, in CI and in the prerender build.

**Non-Goals:** which pages a language's sitemap lists and their `hreflang` alternates (pages without a translation); English URLs without `/en`. Both are separate changes stacked on this one.

## Decisions

### D1. `i18n.languages` is the sitemap language list, through one exported constant

- **Chosen:** `sitemapLanguages` in `src/lib/sitemap-xml.ts` (the default language, then the rest of `i18n.languages`). `buildSitemapIndex`, the `/$lang/sitemap.xml` route's 404 check and the prerender list (`createSitemapPrerenderPages`) all read it. `collectDocsPrerenderPages` stops returning `sitemaps`. Prerender has `failOnError: true`, so a listed sitemap that doesn't render fails the build.
- **Alternatives considered:**
  - The languages with a folder under `content/`, as the prerender list used. Lost: the prerender list also adds every configured language while localizing the OpenAPI pages (`collectOpenApiPages`), so the "content" list already was `i18n.languages` whenever the spec has pages. Measured: `collectDocsPrerenderPages` on the real `content/` with `supportedLanguages: ["en", "de"]` returns `sitemaps: ["/de/sitemap.xml", "/en/sitemap.xml"]` with 233 `/de/` docs pages, none outside `/de/api/`. The index would also have to read the file system at request time to agree with it.
  - Keep both lists and add a build check that they match. Lost: two lists plus a check, where one list makes the mismatch impossible.
  - Only languages with translated pages get a sitemap. Lost here: whether a page counts as translated is the next change's question (fallback pages); this change only removes the second list.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/sitemap-xml.test.ts` "is every configured language, the default first" and "lists one sitemap per sitemap language, in order"; the built `dist/client/sitemap.xml` against the built `dist/client/*/sitemap.xml` files.

### D2. `<lastmod>` is the committer date of the file's last first-parent commit

- **Chosen:** at build time, one `git log -z --first-parent --format=commit:%cI --name-only` over the repository (`-z` so a path git would quote, such as one with `"`, is printed as is) (`src/lib/git-last-modified.server.ts`), memoized per process. Each file gets the date of the newest commit that lists it. The sitemap route looks a page up by its `absolutePath`, which fumadocs-mdx's macro gives relative to the working directory (`content/en/home/index.mdx`, from `base: "content"` in the built `docs` chunk), so the lookup resolves it against the directory git was asked about. The first build with an absolute-only lookup emitted no `<lastmod>` at all.
- **Alternatives considered:**
  - fumadocs-mdx's `lastModified: true` collection option. Lost on two counts. It runs `git log --format=commit:%aI` without `--first-parent` (`node_modules/fumadocs-mdx/dist/last-modified-*.js`), so a page from a pull request merged with a merge commit gets the date its branch commit was authored, which can be days before the page changed on the site. And with `async: true` (`src/lib/docs.ts`) the date is an export of the compiled page body (`toDocData` in `fumadocs-mdx/dist/runtime/server.js`), so the sitemap would have to load every page's compiled MDX to read it. The macro accepts only a boolean, so a custom git function can't be passed (`fumadocs-mdx/dist/macro/index.d.ts`, `lastModified?: T['lastModified']`).
  - Author date (`%aI`) with `--first-parent`. Lost: on a merge commit the author date is when the merge was made, the same as the committer date, but for commits rebased or cherry-picked onto `main` it is the original authoring time, not when the change landed.
  - A `lastModified` frontmatter field. Lost: written by hand, it drifts, and nothing checks it.
  - File modification time. Lost: in a CI checkout every file has the checkout time.
- **Dropped:** none.
- **Evidence:** `git log --first-parent --format='commit:%cI %h' --name-only -3 -- content src` on this repo lists the files of merge commit `a0b67e0` (git 2.56: `--first-parent` implies `--diff-merges=first-parent`). `src/lib/__tests__/git-last-modified.test.ts` builds a repository with a merged branch and checks the dates.

### D3. A shallow clone fails the build

- **Chosen:** `git rev-parse --is-shallow-repository` runs first; `true` throws an error that names `fetch-depth: 0`. CI's checkout (`.github/workflows/ci.yml`) sets `fetch-depth: 0`.
- **Alternatives considered:**
  - Leave out `<lastmod>` in a shallow clone. Lost: the default `actions/checkout` depth is 1, so CI would ship sitemaps without dates and nothing would notice.
  - Run git anyway. Lost: in a shallow clone the oldest fetched commit lists every file, so every page untouched since then gets that commit's date.
  - `fetch-depth: 0` with `filter: blob:none` to skip old file contents. Lost: the full history is 5.34 MiB packed (`git count-objects -vH`), so the filter saves little and adds a partial-clone setup to debug.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/git-last-modified.test.ts` "refuses a shallow clone"; a `vp run build` in a `git clone --depth 1` checkout.

### D4. No `<lastmod>` on API reference URLs

- **Chosen:** pages generated from the OpenAPI spec have no `absolutePath`, so they get no `<lastmod>`.
- **Alternatives considered:**
  - The commit date of `.openapi-spec-sha`. Lost: the build fetches the spec from the spec repository's `main` at build time (`src/lib/openapi.server.ts`), not the pinned SHA, and that commit changes on any spec change, so every endpoint page would get the same date whether or not its operation changed.
  - The build time. Lost: false for every page that didn't change, and it tells crawlers that all of them did.
- **Dropped:** none.
- **Evidence:** `src/lib/openapi.server.ts` `SPEC_URL`; `.github/workflows/generate.yml`.

### D5. No `<lastmod>` on the sitemap index entries

- **Chosen:** the index lists only `<loc>`.
- **Alternatives considered:** the newest `<lastmod>` among the sitemap's URLs. Lost: removing a page changes the sitemap without changing any remaining URL's date, and the API reference URLs have no date at all, so the value would claim the sitemap is older than it is.
- **Dropped:** none.
- **Evidence:** the sitemaps protocol defines an index entry's `lastmod` as the time the sitemap file was modified (sitemaps.org protocol, "Sitemap index XML tag definitions").

### D6. The sitemap index and the per-language sitemaps prerender without retries

- **Chosen:** `/sitemap.xml` and each `/<lang>/sitemap.xml` prerender page set `prerender: {retryCount: 0}` (`createSitemapPrerenderPages` in `scripts/lib/prerender-pages.ts`, used by `vite.config.ts`), so the index or a sitemap that fails to render fails the build.
- **Alternatives considered:**
  - Keep the global `retryCount: 3`. Lost: `@tanstack/start-plugin-core` 1.172.0 (and 1.173.0, the latest) re-queues a failed page with `addCrawlPageTask(page)`, which returns at once because the path is already in `seen` (`dist/esm/prerender.js`), so the page is never retried and its error is dropped. Measured: a build in a `git clone --depth 1` checkout logged one "Encountered error, retrying: /en/sitemap.xml", exited 0, and wrote `dist/client/sitemap.xml` linking `/en/sitemap.xml` with no `dist/client/en/sitemap.xml`.
  - Set `retryCount: 0` for every page. Lost here: it changes how the whole prerender treats failures, which the next layers and other changes don't expect from a sitemap change; recorded as an open question instead.
  - A post-build check that every `<loc>` in `dist/client/sitemap.xml` exists. Lost: a second mechanism for what the prerender's own `failOnError` does once the page has no retries.
- **Dropped:** none.
- **Evidence:** the shallow-clone build before and after this setting (tasks 3.3).

### D7. A page is dated by the newest of its file and the files it `<include>`s

- **Chosen:** `pageLastModified` (`src/lib/git-last-modified.server.ts`) reads the page's MDX, follows every `<include>` the way Fumadocs' `remark-include` resolves it (relative to the including file, or to the working directory when `cwd` is an attribute name; a `#section` suffix dropped), recursively and once per file, and takes the newest git date among them.
- **Alternatives considered:**
  - The page's own file only. Lost: the legal pages include `includes/*-contact-cards.mdx`, which include `includes/company-info.mdx`; measured in the built sitemap, `/en/home/legal/includes/contact-cards` carried 2026-11-03 while `company-info.mdx` changed on 2026-11-24 (d62763b), so a crawler trusting `<lastmod>` could skip a page whose company details changed.
  - Parse the MDX with Fumadocs' remark pipeline to find includes. Lost: it compiles every page a second time for a tag that has one plain-text form in `content/`.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/git-last-modified.test.ts` "dates a page by the newest file it includes, however deep" and "resolves an include the way Fumadocs does"; the built sitemap's legal page dates (tasks 3.2). The text match also counts an `<include>` written inside a code block or frontmatter: one naming an existing file can only make the date newer, and one naming a missing `.md`/`.mdx` file fails the read and, with D6, the build. No page in `content/` has one. `::include` directives aren't followed; `src/lib/docs.ts` configures no remark-directive, so none render.

### D8. The sitemap fails when content pages can't be dated

- **Chosen:** `datePages` (`src/lib/sitemap-xml.ts`) dates every page that has an `absolutePath`, throws if a page whose `data.type` is `"docs"` (the `multiple()` key for `content/` in `src/lib/source.server.ts`) has none, and throws if the sitemap has pages and none gets a date. With D6, either fails the build. Every language's sitemap has content pages (English ones fill in through `fallbackLanguage`), so a sitemap with no date at all means the lookup is broken.
- **Alternatives considered:**
  - Rely on the file read in D7 alone. Lost: an independent fix check measured that a path resolved against another base fails the build, but an `absolutePath` that is `undefined` for every page (it is optional in fumadocs-core's types, and only this route reads it) built with exit 0 and no `<lastmod>`.
  - Date only the pages whose `data.type` is `"docs"`. Lost: an independent fix check renamed the `multiple()` key and the build passed with no `<lastmod>`; dating by `absolutePath` doesn't depend on the key.
  - Require a date for every content page. Lost: a new page that isn't committed yet has none (the spec says it gets no `<lastmod>`), so every local build with an uncommitted page would fail.
  - A route-level test on the real `source`. Lost: `source.server.ts` needs the fumadocs-mdx build output and the OpenAPI spec fetched at build time; the build itself runs the route on the real source, so the throw is the test.
- **Dropped:** none.
- **Evidence:** `src/lib/__tests__/sitemap-xml.test.ts` "fails on a content page without a file path", "dates a page by its file whatever its source key" and "fails when no page gets a date".

## Risks / Trade-offs

- [A shallow local clone (some agent VMs start shallow) can't run `vp build` or render a sitemap in `vp dev`] → the error says to fetch the full history; `git fetch --unshallow` fixes it.
- [`<lastmod>` follows the file, not the rendered text] → any change to a page's files moves its date, including an import or markup edit that leaves the text the same (#163's `Callout` import swap dated 15 of the 96 pages), and a change to a shared MDX component in `src/components/mdx` moves none. Accepted: a date too new costs a crawler one extra fetch, and dating component changes would date every page that uses them.
- [A transient loopback failure on a sitemap now fails the build instead of retrying] → the retry never ran anyway (D6); rerun the job.
- [Pull request builds check out GitHub's merge ref, whose first parent is the base branch] → a preview sitemap dates the pull request's pages to when that ref was made; production builds `main`.
- [`git` is needed at build time] → it already is: CI checks out with git, and lefthook's pre-push runs `vp build` in the working tree, so a push from a shallow clone fails there until `git fetch --unshallow`.
- [`vp dev` reads the dates once per process] → a commit made while the dev server runs, or a `git fetch --unshallow` after a shallow-clone error, shows up after a restart; builds are unaffected.
- [The first-parent commit date comes before crawlers can see the change] → CI builds, uploads and then `rollout.yml` ramps traffic over up to an hour, and a commit made or rebased locally carries its local time, not the push time. A crawler fetching the page in that window gets the old content after the date it will later read; it picks up the change on its next recrawl. No source inside the build knows the rollout time, and the build time is false for every unchanged page (D4).

## Open Questions

- Every other prerendered page still has `retryCount: 3`, so any page that fails to render is dropped from `dist/client` without failing the build (D6). Fixing that for all pages (no retries, or a fixed retry upstream) is outside this change.
