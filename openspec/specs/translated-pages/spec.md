# translated-pages Specification

## Purpose

TBD - created by archiving change list-only-translated-pages. Update Purpose after archive.

## Requirements

### Requirement: A language's sitemap lists only the pages written in that language

`/{lang}/sitemap.xml` SHALL list a page only when its content exists in `lang`. A page the fallback language fills in SHALL be left out of that language's sitemap.

#### Scenario: A partly translated language

- **WHEN** the content is `en/a`, `en/b` and `de/a`
- **THEN** `/de/sitemap.xml` lists `/de/a` and not `/de/b`, and `/sitemap-en.xml` lists `/a` and `/b`

### Requirement: Sitemap alternates name only the languages that have the page

Each sitemap URL SHALL carry one `hreflang` alternate per language whose content has that page, and an `x-default` alternate pointing at the default language's page when that page exists.

#### Scenario: A page with no translation

- **WHEN** `en/b` has no German file
- **THEN** the `/b` entry has alternates `en` and `x-default`, both `/b`, and no `de` alternate

#### Scenario: A translated page

- **WHEN** both `en/a` and `de/a` exist
- **THEN** the `/a` and `/de/a` entries both have alternates `en` (`/a`), `de` (`/de/a`) and `x-default` (`/a`)

#### Scenario: A page only one translation has

- **WHEN** `de/c` exists and `en/c` does not
- **THEN** the `/de/c` entry has a `de` alternate and no `x-default`

### Requirement: A fallback page names the original as its canonical

A page served under `/{lang}/...` with content from the fallback language SHALL carry `<link rel="canonical">` to the fallback language's URL of that page, and its JSON-LD SHALL describe that URL in that language. A page whose content exists in `lang` SHALL keep a canonical to itself.

#### Scenario: A German URL showing the English page

- **WHEN** a reader opens `/de/b` and only `en/b` exists
- **THEN** the canonical link is `https://developers.rixl.com/b`, and the JSON-LD `url` is that URL with `inLanguage` `en` and breadcrumbs with the English titles

#### Scenario: A translated page

- **WHEN** a reader opens `/de/a` and `de/a` exists
- **THEN** the canonical link is `https://developers.rixl.com/de/a`

### Requirement: A fallback page declares the language of its content

The title, description, body and table-of-contents entries of a fallback page SHALL carry `lang` set to the language of its content. Interface strings inside them (copy buttons, API section labels) SHALL carry the interface language.

#### Scenario: English content under a German URL

- **WHEN** a reader opens `/de/b` and only `en/b` exists
- **THEN** the page's title, description, body and table-of-contents entries have `lang="en"`, and the copy buttons inside the body have `lang="de"`

### Requirement: Every page a language's navigation links is prerendered

For every language it builds, the build SHALL prerender each default-language page under that language too, so a link in that language's navigation to a page it has no translation of does not 404.

#### Scenario: A partly translated language is built

- **WHEN** the content is `en/home/index.mdx`, `en/home/guide.mdx` and `de/home/index.mdx`
- **THEN** the build prerenders `/de/home` and `/de/home/guide`

#### Scenario: A translation links an untranslated page in its own language

- **WHEN** `de/home/index.mdx` links `/de/home/guide#setup` and only `en/home/guide.mdx` exists
- **THEN** the build's link check accepts the link

### Requirement: A redirect route stays in its language

A prerendered redirect from `/{lang}/...` SHALL point at a page under the same language, even when the page it lands on is a fallback page whose canonical is the unprefixed English URL.

#### Scenario: The German API index lands on an English-only operation

- **WHEN** `/de/api` lands on `/de/api/videos`, whose canonical is the unprefixed English `/api/videos`
- **THEN** `_redirects` has `/de/api /de/api/videos 307` and `/de/api/ /de/api/videos 307`
