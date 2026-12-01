import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {afterEach, beforeEach, describe, expect, it, vi} from "vite-plus/test";
import {linkCheckPlugin} from "../vite-plugin-link-check";

let root: string;

async function page(relativePath: string, content: string) {
  const file = path.join(root, "content", relativePath);
  await fs.mkdir(path.dirname(file), {recursive: true});
  await fs.writeFile(file, content);
}

function checkLinks(): Promise<void> {
  const hook = linkCheckPlugin({defaultLanguage: "en"}).buildStart;
  // The plugin defines buildStart as a plain function and never reads the Rollup context.
  return (hook as () => Promise<void>)();
}

describe("linkCheckPlugin", () => {
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), "link-check-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(root, {recursive: true, force: true});
  });

  it("runs only at build time", () => {
    expect(linkCheckPlugin({defaultLanguage: "en"}).apply).toBe("build");
  });

  it("accepts links to pages, headings, repeated headings and generated routes", async () => {
    await page("en/home/index.mdx", "# Home\n\n## Setup\n\n## Setup\n");
    await page(
      "en/home/guide.mdx",
      [
        "# Guide",
        "[home](/home) [setup](/home#setup) [second setup](/home#setup-1)",
        "[markdown](/home/guide.md) [image](/og/home/guide/image.png)",
        "[llms](/llms-full.txt) [api](/api) [search](/api/search/en) [sitemap](/sitemap.xml) [en sitemap](/sitemap-en.xml)",
        '<Card href="/home" />',
      ].join("\n")
    );

    await expect(checkLinks()).resolves.toBeUndefined();
  });

  it("accepts links to the default language's pages under a partly translated language", async () => {
    await page("en/home/index.mdx", "# Home");
    await page("en/home/guide.mdx", "# Guide\n\n## Setup\n");
    await page(
      "de/home/index.mdx",
      "[guide](/de/home/guide) [setup](/de/home/guide#setup) [markdown](/de/home/guide.md) [image](/de/og/home/guide/image.png)"
    );

    await expect(checkLinks()).resolves.toBeUndefined();
  });

  it("ignores headings inside code blocks", async () => {
    await page("en/home/index.mdx", "# Home\n\n```md\n## Not a heading\n```\n");
    await page("en/home/guide.mdx", "[bad](/home#not-a-heading)");

    await expect(checkLinks()).rejects.toThrow("Broken internal links found in 1 file(s).");
  });

  it("fails the build on a link to a missing page or heading", async () => {
    await page("en/home/index.mdx", "# Home");
    await page("en/home/guide.mdx", "[missing](/home/nope)");
    await page("en/home/other.mdx", '<Card href="/home#nope" />');

    await expect(checkLinks()).rejects.toThrow("Broken internal links found in 2 file(s).");
  });

  it("fails on a link to the old /en/ URL of a page", async () => {
    await page("en/home/index.mdx", "# Home");
    await page("en/home/guide.mdx", "[old](/en/home)");

    await expect(checkLinks()).rejects.toThrow("Broken internal links found in 1 file(s).");
  });
});
