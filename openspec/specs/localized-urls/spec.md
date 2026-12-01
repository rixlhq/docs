# localized-urls Specification

## Purpose

Where each language's pages and derived files (Markdown, OG images, `llms.txt`, sitemaps) live: English unprefixed, other languages under `/<lang>/`, and old `/en/` URLs redirected.

## Requirements

### Requirement: English pages are served unprefixed

The site SHALL serve each default-language (English) page at `/<slugs>` and each page of another configured language at `/<lang>/<slugs>`. The page's canonical link, JSON-LD `url` and breadcrumb items, and its sitemap `<loc>` SHALL use that URL. No page SHALL be served under `/en/`.

#### Scenario: An English page

- **WHEN** a crawler requests `/home/getting-started/overview`
- **THEN** it gets the page with `<link rel="canonical" href="https://developers.rixl.com/home/getting-started/overview">`

#### Scenario: A translated page

- **WHEN** a German page exists for `home`
- **THEN** it is served at `/de/home` and its canonical is `https://developers.rixl.com/de/home`

### Requirement: Derived files follow the page URL

The Markdown version of a page SHALL be at its page URL plus `.md`. Its OG image SHALL be at `/og/<slugs>/image.png` for English and `/<lang>/og/<slugs>/image.png` for another language. `llms.txt` and `llms-full.txt` SHALL be at the root for English and under `/<lang>/` for another language, and their links SHALL use these URLs.

#### Scenario: An agent follows llms.txt

- **WHEN** an agent requests `/llms.txt`
- **THEN** every page link is an unprefixed `.md` URL such as `https://developers.rixl.com/home.md`, and each one is a built file

#### Scenario: A page's OG image

- **WHEN** a page at `/home` is rendered
- **THEN** its `og:image` is `https://developers.rixl.com/og/home/image.png`

### Requirement: The English sitemap is at the root

A sitemap may only list URLs under its own folder, so the English sitemap SHALL be `/sitemap-en.xml` and another language's sitemap `/<lang>/sitemap.xml`. `/sitemap.xml` SHALL link the English sitemap first, and `hreflang` alternates SHALL use the unprefixed English URL for `en` and `x-default`.

#### Scenario: A crawler reads the sitemap index

- **WHEN** a crawler requests `/sitemap.xml`
- **THEN** its first `<loc>` is `https://developers.rixl.com/sitemap-en.xml`, whose `<loc>` entries have no `/en/` prefix

### Requirement: Old /en/ URLs redirect permanently

A request for `/en` or any `/en/<path>` SHALL get a 301 redirect to the same path without the `/en` prefix, except `/en/sitemap.xml`, which SHALL redirect to `/sitemap-en.xml`.

#### Scenario: A link from rixl.com to an old page URL

- **WHEN** a browser requests `/en/home/getting-started/overview`
- **THEN** the response is 301 with `Location: /home/getting-started/overview`

#### Scenario: A search engine rechecks the old sitemap

- **WHEN** a crawler requests `/en/sitemap.xml`
- **THEN** the response is 301 with `Location: /sitemap-en.xml`

### Requirement: Internal links use the new URLs

Every internal link the site renders (navigation, footer, breadcrumbs, sidebar, pages under `content/`) SHALL point at the unprefixed English URL or the `/<lang>/` URL, never at `/en/`. The build SHALL fail on a Markdown link or a `Card` or `Link` `href` in a page under `content/` that points at a page that does not exist; raw `<a href>` in content and links from navigation, footer and sidebar code are not checked by the build.

#### Scenario: A page links to an old URL

- **WHEN** a page under `content/en/` links to `/en/home`
- **THEN** the build's link check fails
