import {describe, expect, it} from "vite-plus/test";
import {baseOptions, FooterSections} from "../layout.shared";

const sectionLinks = {
  home: "/home/getting-started/overview",
  sdk: "/sdk",
  api: "/api/analytics/dashboards/get-analytics-v1-dashboard",
};

function navLink(text: string) {
  return baseOptions("en", sectionLinks).links?.find((link) => "text" in link && link.text === text);
}

describe("docs navigation", () => {
  it("sends the logo to /home rather than / which redirects there", () => {
    expect(baseOptions("en").nav?.url).toBe("/home");
  });

  it("links API to its first page, which /api only redirects to, and keeps it active across the section", () => {
    expect(navLink("APIs")).toMatchObject({url: sectionLinks.api, activeSubfolders: ["/api"]});
  });

  it("links MCP to /mcp in the header and footer", () => {
    expect(navLink("MCP")).toMatchObject({url: "/mcp", activeSubfolders: ["/mcp"]});
    const urls = FooterSections("en").flatMap((section) => section.links.map((link) => link.url));
    expect(urls).toContain("/mcp");
  });

  it("links Discord at its final address instead of the discord.gg short link", () => {
    const urls = FooterSections("en").flatMap((section) => section.links.map((link) => link.url));
    expect(urls).toContain("https://discord.com/invite/GZr8G3KgcH");
    expect(urls.some((url) => url.includes("discord.gg"))).toBe(false);
  });
});
