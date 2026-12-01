# sitemap Specification

## Purpose

Which per-language sitemaps `/sitemap.xml` lists, and the `<lastmod>` date each sitemap URL carries.

## Requirements

### Requirement: The index lists exactly the sitemaps the build emits

`/sitemap.xml` SHALL list one sitemap per configured language (`i18n.languages`): `/sitemap-en.xml` for the default language, first, and `/<lang>/sitemap.xml` for each other language, and the build SHALL prerender exactly those sitemaps. A listed sitemap that fails to render SHALL fail the build.

#### Scenario: One configured language

- **WHEN** `i18n.languages` is `["en"]` and the site is built
- **THEN** `dist/client/sitemap.xml` lists only `/sitemap-en.xml`, and `dist/client/sitemap-en.xml` exists

#### Scenario: A language that is not configured

- **WHEN** a crawler requests `/de/sitemap.xml` and `de` is not in `i18n.languages`
- **THEN** the response is 404, and the index does not list it

### Requirement: Content pages carry the date a file of the page last changed on the deployed branch

Each sitemap URL whose page comes from a file under `content/` SHALL carry `<lastmod>` with the committer date of the last commit on the first-parent history of the built commit that changed that file or any file it `<include>`s, at any depth. A page none of whose files has such a commit (not yet committed) SHALL get no `<lastmod>`.

#### Scenario: A page whose included file changed

- **WHEN** `content/en/home/legal/privacy-policy.mdx` includes `includes/privacy-contact-cards.mdx`, which includes `company-info.mdx`, and only `company-info.mdx` changes
- **THEN** `/home/legal/privacy-policy` has `<lastmod>` on the date of that change

#### Scenario: A page changed by a merged pull request

- **WHEN** a pull request authored on day 1 changes `content/en/home/index.mdx` and is merged into `main` on day 5, and `main` is built
- **THEN** `/home` has `<lastmod>` on day 5, the merge date

#### Scenario: A page not yet committed

- **WHEN** the site is built with a new, uncommitted MDX file
- **THEN** its URL is listed without `<lastmod>`

### Requirement: Undatable content pages fail the sitemap

Rendering a sitemap SHALL fail when a page from `content/` has no file path, or when the sitemaps have pages and none of them, across every language, gets a `<lastmod>`.

#### Scenario: A lookup that dates nothing

- **WHEN** the page paths don't match the paths git reports, so no page gets a date
- **THEN** rendering `/sitemap-en.xml` fails and the build fails, instead of shipping a sitemap without dates

#### Scenario: A new language whose pages aren't committed yet

- **WHEN** the site is built with a language whose only translated page is a new, uncommitted MDX file
- **THEN** that language's sitemap lists the page without `<lastmod>`, and every sitemap renders

### Requirement: Generated pages and the index carry no lastmod

API reference URLs (generated from the OpenAPI spec, with no file in `content/`) and the entries of `/sitemap.xml` SHALL carry no `<lastmod>`.

#### Scenario: An API reference page

- **WHEN** `/sitemap-en.xml` is built
- **THEN** no `/api/...` URL has `<lastmod>`

### Requirement: A shallow clone cannot build sitemap dates

Rendering a sitemap SHALL fail when the git checkout is shallow, with a message that names full-history checkout (`fetch-depth: 0`), instead of giving every page the date of the clone's oldest commit.

#### Scenario: CI with the default checkout depth

- **WHEN** the build runs in a `git clone --depth 1` checkout
- **THEN** the build fails and the error says to fetch the full history
