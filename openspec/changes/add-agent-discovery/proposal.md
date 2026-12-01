## Why

Lighthouse's Agentic Browsing audits failed on developers.rixl.com: `/llms.txt` returned the 404 page and `/.well-known/ard.json` did not exist. Only `/en/llms-full.txt` and the per-page `.md` files were served, so an agent had no index to start from. Page `og:image` tags were relative paths (`/en/og/home/image.png`), which the Open Graph protocol does not allow; it requires an absolute URL.

## What Changes

- `/llms.txt` (default language) and `/{lang}/llms.txt` (other languages): a Markdown index (H1, summary, one link per page to its `.md` file, grouped as guides, SDKs and API reference).
- `/llms-full.txt` serves the default language's full text; other languages serve theirs at `/{lang}/llms-full.txt`.
- `/.well-known/ard.json`: an ARD v0.91 manifest listing the Rixl HTTP API's OpenAPI specification.
- `og:image` and `twitter:image` become absolute URLs.

## Capabilities

### New Capabilities

- `agent-discovery`: llms.txt index and full text, ARD manifest.

### Modified Capabilities

None.

## Non-goals

- An MCP server or agent skills: Rixl publishes none, so the manifest lists only the API specification.
- Serving the OpenAPI file from this site: the manifest points at the spec repo, the same source the build reads.

## Acceptance

- `/llms.txt` starts with `# ` and every link resolves to a built `.md` file.
- `/.well-known/ard.json` validates against the ARD `ArdManifest` schema.
- A page's `og:image` starts with `https://developers.rixl.com/`.
