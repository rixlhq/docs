# Design

## Context

See `proposal.md` for motivation. The docs site resolves content pages from `content/en/<slugs>`, derives `.md`, OG image, sitemap, and `llms-full.txt` entries dynamically from `source.getPages()`, and builds `/llms.txt` via `renderLlmsIndex` in `src/lib/llms-index.ts`.

## Goals / Non-Goals

**Goals:**

- Serve `/mcp` as a top-level root section matching existing section conventions (`home`, `sdk`).
- Ensure `/mcp` is discoverable from navigation, developer guides, `/llms.txt`, `/llms-full.txt`, and `/sitemap-en.xml`.
- Document exact MCP protocol details verified from `rixlhq/gateway` and `rixlhq/skills`.

**Non-Goals:**

- Adding custom runtime routes under `src/routes/` when `content/en/mcp/index.mdx` already routes via `src/routes/{-$lang}/$.tsx`.

## Decisions

### D1. Top-level section at `content/en/mcp/index.mdx` with `content/en/mcp/meta.json`

- **Chosen:** Place the page at `content/en/mcp/index.mdx` with `content/en/mcp/meta.json` (`"root": true`, `"title": "MCP"`, `"pagesIndex": "index"`, `"pages": []`), add a top-level `MCP` link in `src/lib/layout.shared.tsx` (nav and footer) backed by `messages/en.json`, and link to `/mcp` from `content/en/home/index.mdx`, `content/en/home/developer/overview.mdx`, and `content/en/home/developer/api-keys.mdx`.
- **Alternatives considered:**
  - Place the page under `content/en/home/developer/mcp.mdx`. It lost: that serves `/home/developer/mcp`, not `/mcp`.
  - Add `[MCP Server](/mcp)` inside `content/en/home/developer/meta.json`. It lost: `hasPrefixInNode` in `src/lib/server/docs-loader.ts` searches `root.children` in order and matches any child page whose URL starts with `/mcp`, which would match `home` before `mcp` and render the Home sidebar on `/mcp`.
- **Dropped:** Linking `/mcp` inside `content/en/home/developer/meta.json` was considered and dropped before implementation after inspecting `hasPrefixInNode` in `src/lib/server/docs-loader.ts`.
- **Evidence:** `scripts/lib/prerender-pages.ts` maps `content/en/mcp/index.mdx` to `/mcp`, `/mcp.md`, and `/og/mcp/image.png`; `src/lib/__tests__/footer-links.test.ts` accepts `/mcp` when `content/en/mcp/index.mdx` exists.

### D2. Add `{slug: "mcp", title: "MCP"}` to `SECTIONS` in `src/lib/llms-index.ts`

- **Chosen:** Add `{slug: "mcp", title: "MCP"}` to `SECTIONS` after `sdk` (before `api`) in `src/lib/llms-index.ts`.
- **Alternatives considered:**
  - Leave `SECTIONS` unchanged (`home`, `sdk`, `api`). It lost: `renderLlmsIndex` filters strictly by `SECTIONS`, so `/mcp.md` would be silently omitted from `/llms.txt`.
  - Group `mcp` under `Guides` (`home`). It lost: `page.slugs[0]` is `"mcp"`, and keeping a distinct `## MCP` section lets AI clients spot MCP integration before scrolling past the API reference.
- **Dropped:** None.
- **Evidence:** `src/lib/__tests__/llms-index.test.ts` asserts section ordering (`Guides`, `SDKs`, `API reference`), which remains preserved, plus a dedicated test for `/mcp` pages.

### D3. Tooling and copy alignment with `rixlhq/gateway` and `rixlhq/skills`

- **Chosen:** Document the two tools registered in `rixlhq/gateway` (`search_endpoints` and `call`), Streamable HTTP at `https://api.rixl.com/mcp`, `X-API-Key` header auth, flat dotted parameter conventions, and the `rixlhq/skills` installation (`npx skills add rixlhq/skills`), framed around RIXL Media Cloud workflows without internal transport or restricted policy jargon.
- **Alternatives considered:**
  - Document per-domain tools (`media`, `analytics`, etc.). It lost: `rixlhq/gateway/internal/mcp/tools/tools.go` replaced per-domain tools with `search_endpoints` and `call` (confirmed by `TestE2EListToolsAdvertisesSearchAndCall` in `e2e_test.go`).
- **Dropped:** None.
- **Evidence:** `rixlhq/gateway/internal/mcp/server.go`, `rixlhq/gateway/internal/mcp/tools/tools.go`, and `rixlhq/skills/skills/rixl/SKILL.md`.

## Risks / Trade-offs

- [Upstream MCP tool or client config changes in `rixlhq/gateway` or `rixlhq/skills`] → Mitigation: Link directly to `/api` and `https://github.com/rixlhq/skills` for evolving operation catalogs and skill updates.
