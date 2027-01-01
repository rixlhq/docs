import {describe, expect, it} from "vite-plus/test";
import * as fc from "fast-check";
import {renderLlmsIndex, type LlmsIndexPage} from "@/lib/llms-index";

const baseUrl = new URL("https://developers.rixl.com");

const pages: LlmsIndexPage[] = [
  {url: "/sdk/media-react", slugs: ["sdk", "media-react"], title: "React", description: "Player for React."},
  {url: "/home/getting-started", slugs: ["home", "getting-started"], title: "Getting started"},
  {url: "/api/videos/list", slugs: ["api", "videos", "list"], title: "List videos", description: "  "},
];

function render(input: LlmsIndexPage[] = pages) {
  return renderLlmsIndex({lang: "en", pages: input, baseUrl});
}

describe("renderLlmsIndex", () => {
  it("starts with an H1, as the llms.txt format requires", () => {
    expect(render().split("\n")[0]).toBe("# Rixl Developer Documentation");
  });

  it("links each page to its absolute Markdown URL with its description", () => {
    expect(render()).toContain("- [React](https://developers.rixl.com/sdk/media-react.md): Player for React.");
  });

  it("leaves the description off a page without one", () => {
    expect(render()).toContain("- [Getting started](https://developers.rixl.com/home/getting-started.md)\n");
  });

  it("links the OpenAPI spec served from this site, not from GitHub", () => {
    expect(render()).toContain(
      "- [OpenAPI specification](https://developers.rixl.com/openapi.yaml): the Rixl HTTP API contract, also at https://developers.rixl.com/openapi.json\n"
    );
    expect(render()).not.toContain("raw.githubusercontent.com");
  });

  it("treats a blank description as none", () => {
    expect(render()).toContain("- [List videos](https://developers.rixl.com/api/videos/list.md)\n");
  });

  it("keeps a multi-line description on its list line", () => {
    const text = render([{url: "/home/a", slugs: ["home", "a"], title: "A", description: "First line.\n  Second line."}]);
    expect(text).toContain("- [A](https://developers.rixl.com/home/a.md): First line. Second line.\n");
  });

  it("orders sections as guides, SDKs, then the API reference", () => {
    const text = render();
    const order = ["## Guides", "## SDKs", "## API reference"].map((heading) => text.indexOf(heading));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("omits a section with no pages", () => {
    expect(render([pages[0]!])).not.toContain("## Guides");
  });

  it("lists /mcp pages under an MCP section", () => {
    const text = render([...pages, {url: "/mcp", slugs: ["mcp"], title: "MCP Server", description: "Connect AI tools."}]);
    expect(text).toContain("## MCP\n\n- [MCP Server](https://developers.rixl.com/mcp.md): Connect AI tools.\n");
  });

  it("points at the full text for the same language", () => {
    expect(renderLlmsIndex({lang: "fr", pages, baseUrl})).toContain("https://developers.rixl.com/fr/llms-full.txt");
  });

  it("[property] lists every page in a known section exactly once", () => {
    const section = fc.constantFrom("home", "sdk", "mcp", "api");
    const page = fc.record({
      section,
      leaf: fc.stringMatching(/^[a-z][a-z0-9-]{0,20}$/u),
      title: fc.stringMatching(/^[A-Za-z][A-Za-z ]{0,20}$/u),
    });
    fc.assert(
      fc.property(fc.uniqueArray(page, {selector: (p) => `${p.section}/${p.leaf}`}), (generated) => {
        const input = generated.map((p) => ({url: `/${p.section}/${p.leaf}`, slugs: [p.section, p.leaf], title: p.title}));
        const text = render(input);
        return input.every((p) => text.split(`(https://developers.rixl.com${p.url}.md)`).length === 2);
      })
    );
  });
});

describe("the full-text link", () => {
  it("is at the root for English", () => {
    expect(renderLlmsIndex({lang: "en", pages, baseUrl})).toContain(
      "The full text of all pages is at https://developers.rixl.com/llms-full.txt."
    );
  });
});
