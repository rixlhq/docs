import {existsSync} from "node:fs";
import {join} from "node:path";
import {describe, expect, it} from "vite-plus/test";
import {FooterBottomLinks, FooterSections} from "../layout.shared";

const contentRoot = join(import.meta.dirname, "../../../content/en");
const routedPages = new Set(["/api"]);

function isPublishedPage(url: string) {
  if (routedPages.has(url)) return true;
  const page = join(contentRoot, url);
  return existsSync(`${page}.mdx`) || existsSync(join(page, "index.mdx"));
}

describe("docs footer", () => {
  it("links only to published docs pages or other sites", () => {
    const urls = [...FooterSections("en").flatMap((section) => section.links), ...FooterBottomLinks("en")].map((link) => link.url);
    const dead = urls.filter((url) => url.startsWith("/") && !isPublishedPage(url));

    expect(dead).toEqual([]);
  });

  it("sends help to the support page on rixl.com", () => {
    const support = FooterSections("en")
      .flatMap((section) => section.links)
      .find((link) => link.url === "https://rixl.com/support");

    expect(support?.external).toBe(true);
  });
});
