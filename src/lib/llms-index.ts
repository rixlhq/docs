import {localizePath} from "./locale-path.ts";

export type LlmsIndexPage = {
  url: string;
  slugs: string[];
  title: string;
  description?: string;
};

const SECTIONS = [
  {slug: "home", title: "Guides"},
  {slug: "sdk", title: "SDKs"},
  {slug: "mcp", title: "MCP"},
  {slug: "api", title: "API reference"},
] as const;

function renderLink(page: LlmsIndexPage, baseUrl: URL) {
  const href = new URL(`${page.url}.md`, baseUrl).toString();
  const description = page.description?.replace(/\s+/gu, " ").trim();
  return description ? `- [${page.title}](${href}): ${description}` : `- [${page.title}](${href})`;
}

export function renderLlmsIndex({lang, pages, baseUrl}: {lang: string; pages: LlmsIndexPage[]; baseUrl: URL}) {
  const fullTextUrl = new URL(localizePath(lang, "/llms-full.txt"), baseUrl).toString();
  const lines = [
    "# Rixl Developer Documentation",
    "",
    "> Guides, SDK references and the HTTP API reference for Rixl, the media platform for uploading, processing and delivering video and images.",
    "",
    `Every link below is the Markdown version of a page. The full text of all pages is at ${fullTextUrl}.`,
  ];

  for (const section of SECTIONS) {
    const sectionPages = pages.filter((page) => page.slugs[0] === section.slug).sort((a, b) => a.url.localeCompare(b.url));
    if (sectionPages.length === 0) continue;
    lines.push("", `## ${section.title}`, "", ...sectionPages.map((page) => renderLink(page, baseUrl)));
  }

  lines.push(
    "",
    "## Optional",
    "",
    `- [Full documentation text](${fullTextUrl}): every page above in one file`,
    `- [OpenAPI specification](${new URL("/openapi.yaml", baseUrl).toString()}): the Rixl HTTP API contract, also at ${new URL("/openapi.json", baseUrl).toString()}`,
    "- [Rixl](https://rixl.com/llms.txt): product, pricing and company pages"
  );

  return `${lines.join("\n")}\n`;
}
