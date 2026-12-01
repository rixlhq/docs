## Decisions

### D1. Index content: one link per page to its `.md` file, grouped by top-level section

- **Chosen:** list every page that has a Markdown version, link to its absolute `.md` URL, group by the first slug (`home`, `sdk`, `api`), end with an `Optional` section for the full text, the OpenAPI spec and rixl.com's own llms.txt.
- **Alternatives considered:**
  - Link to HTML pages. It lost: the llmstxt.org format recommends Markdown targets, and the `.md` files already exist.
  - Follow the sidebar page tree with its separators. It lost: separators are display groupings, and the tree mixes in folders without pages.
  - Leave API operations out. It lost: they are what an agent most often needs.
- **Evidence:** `src/lib/__tests__/llms-index.test.ts`; after `vp run build`, all 332 links in `dist/client/en/llms.txt` resolve to files in `dist/client`.

### D2. Root files mirror the default language

- **Chosen:** `/llms.txt` and `/llms-full.txt` render the default language, prerendered alongside the per-language files.
- **Alternatives considered:**
  - A `_redirects` rule to `/en/llms.txt`. It lost: some agents and audit tools do not follow redirects for `/llms.txt`.
  - A root index linking to each language's index. It lost: with one language it is an extra hop with no content.
- **Evidence:** `cmp dist/client/llms.txt dist/client/en/llms.txt` and the same for `llms-full.txt` report no difference.

### D3. ARD manifest: one entry for the OpenAPI specification

- **Chosen:** a static `public/.well-known/ard.json` with one entry, type `application/vnd.oai.openapi` (the IANA-registered OpenAPI YAML type), pointing at `rixlhq/openapi`'s `openapi.yaml`.
- **Alternatives considered:**
  - Make `/.well-known/ard.json` return 404, so the audit reports Not Applicable. It lost: the owner asked for a real manifest.
  - An `llms.txt` entry with type `text/markdown`. It lost: ARD has no type for documentation, and a non-`application/*` type outside the standard list draws a Lighthouse warning.
  - An MCP server card or agent skill entry. It lost: Rixl publishes neither, and the manifest must not advertise resources that don't exist.
- **Why the identifier publisher is `rixl.com`:** the identifier names the publisher, not the host serving the file, so rixl.com and developers.rixl.com list the same resource under one identifier.
- **Evidence:** the file validates against `ArdManifest` in https://github.com/ards-project/ard-spec/blob/main/spec/schemas/ard-entry.schema.json (ajv, draft 2020-12); a manifest with an invalid identifier and no `url`/`data` fails the same check. Each representative query maps to a path in the spec (`/media/v1/projects/{project_id}/videos/upload`, `/media/v1/projects/{project_id}/videos`, `/feeds/v1/projects/{project_id}/feeds`, `/media/v1/images/{image_id}`).

### D4. Absolute OG image URLs

- **Chosen:** resolve the image path against `getBaseUrl()`, as the canonical link already does.
- **Alternatives considered:** keep relative paths. It lost: the Open Graph protocol defines `og:image` as a URL, and crawlers that don't resolve relative ones show no image.
- **Evidence:** `dist/client/en/home.html` carries `og:image` `https://developers.rixl.com/en/og/home/image.png`.
