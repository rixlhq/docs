# Proposal

## Why

Rixl Media Cloud exposes a hosted Model Context Protocol (MCP) server at `https://api.rixl.com/mcp` along with an Agent Skill in `rixlhq/skills`, yet `developers.rixl.com` has no `/mcp` documentation page. Developers and AI coding tools have no canonical reference for connecting Claude Code, Cursor, VS Code, Codex, ChatGPT, or Agent Skills to Rixl Media Cloud, and `/llms.txt` (`src/lib/llms-index.ts`) currently only indexes `home`, `sdk`, and `api` slugs, which would drop a top-level `/mcp` page.

## What Changes

- Add a dedicated MCP documentation page at `content/en/mcp/index.mdx` and root navigation metadata at `content/en/mcp/meta.json` so `/mcp`, `/mcp.md`, and `/og/mcp/image.png` are served and prerendered.
- Include the `mcp` section in `src/lib/llms-index.ts` so `/llms.txt` lists `https://developers.rixl.com/mcp.md` and `/llms-full.txt` includes the full page content.
- Add navigation and discovery links to `/mcp` in the site navigation/footer (`src/lib/layout.shared.tsx`, `messages/en.json`) and developer overview guides (`content/en/home/index.mdx`, `content/en/home/developer/overview.mdx`, `content/en/home/developer/api-keys.mdx`).
- Document the exact hosted endpoint (`https://api.rixl.com/mcp`), Streamable HTTP transport, `X-API-Key` header authentication, `search_endpoints` and `call` tools, client setup snippets (Claude Code, Cursor, VS Code, Codex, ChatGPT, and `npx skills add rixlhq/skills`), and RIXL Media Cloud prompt examples.

## Capabilities

### New Capabilities

- `mcp-docs`: Dedicated `/mcp` documentation route, navigation metadata, and `/llms.txt` section indexing for Rixl Media Cloud MCP integration.

### Modified Capabilities

None.

## Impact

- `content/en/mcp/` (`index.mdx`, `meta.json`)
- `content/en/home/` (`index.mdx`, `developer/overview.mdx`, `developer/api-keys.mdx`)
- `src/lib/llms-index.ts`, `src/lib/__tests__/llms-index.test.ts`
- `src/lib/layout.shared.tsx`, `messages/en.json`
- Prerendered static output: `/mcp`, `/mcp.md`, `/og/mcp/image.png`, `/llms.txt`, `/llms-full.txt`, `/sitemap-en.xml`, `/api/search/en`

## Non-goals

- Implementing or modifying the MCP server itself (hosted in `rixlhq/gateway`) or the skill package (`rixlhq/skills`).
- Adding non-English translations for `/mcp` (`en` is the only configured language in `src/lib/i18n.ts`).
- Changing the existing RBAC role description (`Viewer: Read-only access`) in `content/en/home/getting-started/best-practices.mdx`.

## Acceptance

- `https://developers.rixl.com/mcp` (`/mcp`), `/mcp.md`, and `/og/mcp/image.png` are generated during `vp run build` with zero broken links.
- `/llms.txt` lists `https://developers.rixl.com/mcp.md`, `/llms-full.txt` contains the `/mcp` page markdown, and `/sitemap-en.xml` includes `https://developers.rixl.com/mcp`.
- Client setup snippets cover Claude Code, Cursor, VS Code, Codex, ChatGPT, and `npx skills add rixlhq/skills`, and tool documentation matches `search_endpoints` and `call` in `rixlhq/gateway`.
- All `vp check`, `vp test --coverage`, `vp run knip`, `vp run lint:suppressions`, `vp run test:actions`, `vp run build`, and `vp exec openspec validate --all --no-interactive` checks pass.
