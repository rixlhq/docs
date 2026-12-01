## ADDED Requirements

### Requirement: The site serves an llms.txt index per language and at the root

The site SHALL serve `/llms.txt` with the default language's index and `/{lang}/llms.txt` for every other language with pages. The index SHALL start with an H1, follow it with a blockquote summary, and list every page that has a Markdown version as a link to its absolute `.md` URL, with the page description when it has one, under the sections Guides, SDKs and API reference in that order. A section with no pages SHALL be left out.

#### Scenario: An agent reads the root index

- **WHEN** an agent requests `/llms.txt`
- **THEN** it gets `text/plain` Markdown starting with `# Rixl Developer Documentation`, and each page link opens that page's `.md` file

#### Scenario: A page without a description

- **WHEN** a page has no description, or only whitespace
- **THEN** its line is the link alone, with no trailing colon

### Requirement: The site serves the full text at the root

The site SHALL serve `/llms-full.txt` with the default language's full text; other languages serve theirs at `/{lang}/llms-full.txt`.

#### Scenario: An agent asks for the full text without a language

- **WHEN** an agent requests `/llms-full.txt`
- **THEN** it gets the default language's full text

### Requirement: The site publishes an ARD manifest

The site SHALL serve `/.well-known/ard.json`, valid against the ARD v0.91 `ArdManifest` schema, with one entry per published agentic resource. Each entry SHALL carry two to five `representativeQueries` that match operations the resource really offers.

#### Scenario: Lighthouse validates the manifest

- **WHEN** Lighthouse runs its ARD audit
- **THEN** it finds the manifest at the well-known path and reports no schema error
