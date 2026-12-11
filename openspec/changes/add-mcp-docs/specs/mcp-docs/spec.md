# Spec Delta

## Purpose

Serve dedicated Model Context Protocol (MCP) documentation at `/mcp`, expose it in site navigation and `llms.txt` discovery outputs, and keep the documented endpoint, tools, and client setup accurate.

## ADDED Requirements

### Requirement: Dedicated /mcp route and derived outputs

The site SHALL serve the MCP documentation page at `/mcp` (`https://developers.rixl.com/mcp`), its Markdown copy at `/mcp.md`, and its Open Graph image at `/og/mcp/image.png`, and SHALL include `/mcp` in `/sitemap-en.xml`.

#### Scenario: A reader or crawler requests /mcp

- **WHEN** the site is built and `/mcp` is requested
- **THEN** `/mcp`, `/mcp.md`, and `/og/mcp/image.png` are present in the static build output and `/sitemap-en.xml` lists `https://developers.rixl.com/mcp`

### Requirement: Navigation and llms.txt discovery

The site SHALL expose `/mcp` in navigation metadata (`content/en/mcp/meta.json` and header/footer navigation) and SHALL list `https://developers.rixl.com/mcp.md` in `/llms.txt` and its full content in `/llms-full.txt`.

#### Scenario: An AI client reads /llms.txt

- **WHEN** an agent requests `/llms.txt`
- **THEN** the response includes a `## MCP` section linking to `https://developers.rixl.com/mcp.md` with its title and description

#### Scenario: An AI client reads /llms-full.txt

- **WHEN** an agent requests `/llms-full.txt`
- **THEN** the response includes the `/mcp` page heading and full Markdown body

### Requirement: Accurate MCP server and client configuration documentation

The `/mcp` page SHALL document the hosted endpoint `https://api.rixl.com/mcp`, Streamable HTTP transport, `X-API-Key` header authentication, the `search_endpoints` and `call` tools, `npx skills add rixlhq/skills`, and connection snippets for Claude Code, Cursor, VS Code, Codex, and ChatGPT.

#### Scenario: A developer copies a client configuration snippet

- **WHEN** a reader views the client setup section on `/mcp`
- **THEN** connection instructions are present for Claude Code, Cursor, VS Code, Codex, ChatGPT, and the Agent Skill targeting `https://api.rixl.com/mcp` with `X-API-Key`

#### Scenario: A developer checks the MCP tool reference

- **WHEN** a reader checks the tool reference on `/mcp`
- **THEN** only `search_endpoints` (`query`, `limit`) and `call` (`operation`, `args`) are documented alongside concrete RIXL Media Cloud prompt examples
