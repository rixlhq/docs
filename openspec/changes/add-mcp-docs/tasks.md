# Tasks

## 1. Index and navigation updates

- [x] 1.1 Include `mcp` in `SECTIONS` in `src/lib/llms-index.ts`. Evidence: `vp test --project unit src/lib/__tests__/llms-index.test.ts` passes (11 tests, including "lists /mcp pages under an MCP section" and `[property] lists every page in a known section exactly once` covering `mcp`).
- [x] 1.2 Add `MCP` navigation entry in `src/lib/layout.shared.tsx` and `messages/en.json`. Evidence: `vp test --project unit src/lib/__tests__/nav-links.test.ts` passes (4 tests, including "links MCP to /mcp in the header and footer") and `src/lib/__tests__/footer-links.test.ts` passes (2 tests).

## 2. MCP documentation page and cross-links

- [x] 2.1 Create `content/en/mcp/meta.json` and `content/en/mcp/index.mdx` covering `https://api.rixl.com/mcp`, Streamable HTTP transport, `X-API-Key` auth, `search_endpoints` and `call` tools, client configs (Claude Code, Cursor, VS Code, Codex, ChatGPT, `npx skills add rixlhq/skills`), and RIXL Media Cloud prompt examples without forbidden copy terms. Evidence: `vp run build` writes `dist/client/mcp.html`, `dist/client/mcp.md`, `dist/client/og/mcp/image.png`, `dist/client/llms.txt` (`## MCP` -> `https://developers.rixl.com/mcp.md`), `dist/client/llms-full.txt`, and `dist/client/sitemap-en.xml` (`https://developers.rixl.com/mcp`).
- [x] 2.2 Link `/mcp` from `content/en/home/index.mdx`, `content/en/home/developer/overview.mdx`, and `content/en/home/developer/api-keys.mdx`. Evidence: `vp run build` (`rixl-link-check` plugin) succeeds with zero broken internal links.

## 3. Full verification

- [x] 3.1 Verify checks, build, tests, and OpenSpec validation. Evidence: `vp check` (393 files formatted, 0 warnings/errors across 130 files), `vp run knip`, `vp run lint:suppressions`, `vp run build`, `vp test --coverage` (40 test files, 359 tests passed), and `vp exec openspec validate --all --no-interactive` all pass.
