import {describe, expect, it} from "vite-plus/test";
import {buildLocaleSitemap, buildSitemapIndex, sitemapPriority} from "@/lib/sitemap-xml";

const baseUrl = new URL("https://developers.rixl.com");
const pages = [
  {lang: "en", slugs: ["home"]},
  {lang: "en", slugs: ["home", "billing", "overview"]},
  {lang: "de", slugs: ["home", "billing", "overview"]},
];

function locs(xml: string) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);
}

describe("sitemapPriority", () => {
  it.each([
    [{lang: "en", slugs: ["home"]}, "1.0"],
    [{lang: "en", slugs: ["sdk", "media-react"]}, "0.8"],
    [{lang: "de", slugs: ["home"]}, "0.5"],
    [{lang: "de", slugs: ["sdk", "media-react"]}, "0.4"],
  ])("gives %o priority %s", (page, priority) => {
    expect(sitemapPriority(page)).toBe(priority);
  });
});

describe("buildLocaleSitemap", () => {
  it("lists only that language's pages, without the redirecting site root", () => {
    expect(locs(buildLocaleSitemap({pages, lang: "en", baseUrl}))).toEqual([
      "https://developers.rixl.com/en/home",
      "https://developers.rixl.com/en/home/billing/overview",
    ]);
  });

  it("points x-default at the default language", () => {
    expect(buildLocaleSitemap({pages, lang: "en", baseUrl})).toContain(
      'hreflang="x-default" href="https://developers.rixl.com/en/home/billing/overview"'
    );
  });
});

describe("buildSitemapIndex", () => {
  it("lists the default language's sitemap first", () => {
    expect(locs(buildSitemapIndex(baseUrl))[0]).toBe("https://developers.rixl.com/en/sitemap.xml");
  });
});
