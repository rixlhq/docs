import {describe, expect, it} from "vite-plus/test";
import {i18n} from "@/lib/i18n";
import {
  buildLocaleSitemap,
  buildSitemapIndex,
  dateLanguagePages,
  datePages,
  localeSitemapPath,
  sitemapLanguages,
  sitemapPriority,
} from "@/lib/sitemap-xml";

const baseUrl = new URL("https://developers.rixl.com");
const pages = [
  {lang: "en", slugs: ["home"]},
  {lang: "en", slugs: ["home", "billing", "overview"]},
  {lang: "de", slugs: ["home", "billing", "overview"]},
];

function locs(xml: string) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);
}

function alternates(xml: string, path: string) {
  const entry = xml.split("<url>").find((block) => block.includes(`<loc>https://developers.rixl.com${path}</loc>`)) ?? "";
  return [...entry.matchAll(/hreflang="([^"]+)" href="([^"]+)"/gu)].map((match) => [match[1], match[2]]);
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
      "https://developers.rixl.com/home",
      "https://developers.rixl.com/home/billing/overview",
    ]);
  });

  it("links a page only to the languages that have it", () => {
    expect(alternates(buildLocaleSitemap({pages, lang: "en", baseUrl}), "/home")).toEqual([
      ["en", "https://developers.rixl.com/home"],
      ["x-default", "https://developers.rixl.com/home"],
    ]);
  });

  it("links a translation to its original and x-default", () => {
    expect(alternates(buildLocaleSitemap({pages, lang: "de", baseUrl}), "/de/home/billing/overview")).toEqual([
      ["en", "https://developers.rixl.com/home/billing/overview"],
      ["de", "https://developers.rixl.com/de/home/billing/overview"],
      ["x-default", "https://developers.rixl.com/home/billing/overview"],
    ]);
  });

  it("leaves out x-default when the default language lacks the page", () => {
    const xml = buildLocaleSitemap({pages: [{lang: "de", slugs: ["only-de"]}], lang: "de", baseUrl});
    expect(alternates(xml, "/de/only-de")).toEqual([["de", "https://developers.rixl.com/de/only-de"]]);
  });

  it("points x-default at the default language", () => {
    expect(buildLocaleSitemap({pages, lang: "en", baseUrl})).toContain(
      'hreflang="x-default" href="https://developers.rixl.com/home/billing/overview"'
    );
  });

  it("dates a page that has a last-modified date", () => {
    const dated = [{lang: "en", slugs: ["home"], lastModified: new Date("2026-11-30T20:47:38Z")}];

    // The sitemaps.org schema puts lastmod right after loc.
    expect(buildLocaleSitemap({pages: dated, lang: "en", baseUrl})).toMatch(/<\/loc>\s*<lastmod>2026-11-30T20:47:38\.000Z<\/lastmod>/u);
  });

  it("keeps the sitemaps.org elements in schema order, with the hreflang links last", () => {
    const entry = buildLocaleSitemap({pages: [{lang: "en", slugs: ["home"], lastModified: new Date(0)}], lang: "en", baseUrl});
    const order = [...entry.matchAll(/<(loc|lastmod|changefreq|priority|xhtml:link)\b/gu)].map((match) => match[1]);

    expect([...new Set(order)]).toEqual(["loc", "lastmod", "changefreq", "priority", "xhtml:link"]);
  });

  it("leaves out lastmod for a page without one", () => {
    expect(buildLocaleSitemap({pages, lang: "en", baseUrl})).not.toContain("<lastmod>");
  });
});

describe("sitemapLanguages", () => {
  it("is every configured language, the default first", () => {
    expect({first: sitemapLanguages[0], all: [...sitemapLanguages].sort()}).toEqual({
      first: i18n.defaultLanguage,
      all: [...i18n.languages].sort(),
    });
  });
});

describe("buildSitemapIndex", () => {
  it("lists one sitemap per sitemap language, in order", () => {
    expect(locs(buildSitemapIndex(baseUrl))).toEqual(sitemapLanguages.map((lang) => new URL(localeSitemapPath(lang), baseUrl).toString()));
  });

  it("gives its entries no lastmod", () => {
    expect(buildSitemapIndex(baseUrl)).not.toContain("<lastmod>");
  });

  it("puts the default language's sitemap at the root", () => {
    expect(locs(buildSitemapIndex(baseUrl))[0]).toBe("https://developers.rixl.com/sitemap-en.xml");
  });
});

describe("datePages", () => {
  const date = new Date("2026-02-01T00:00:00Z");
  const dates = new Map([["content/en/home.mdx", date]]);
  const lastModified = async (file: string) => dates.get(file);

  it("dates content pages by their file and leaves generated pages undated", async () => {
    const pages = [
      {slugs: ["home"], absolutePath: "content/en/home.mdx", data: {type: "docs"}},
      {slugs: ["new"], absolutePath: "content/en/new.mdx", data: {type: "docs"}},
      {slugs: ["api", "list"], data: {type: "api"}},
    ];

    expect(await datePages({pages, lang: "en", lastModified})).toEqual([
      {lang: "en", slugs: ["home"], lastModified: date},
      {lang: "en", slugs: ["new"], lastModified: undefined},
      {lang: "en", slugs: ["api", "list"], lastModified: undefined},
    ]);
  });

  it("fails on a content page without a file path", async () => {
    const pages = [{slugs: ["home"], data: {type: "docs"}}];

    await expect(datePages({pages, lang: "en", lastModified})).rejects.toThrow(/page \/home has no file path/u);
  });

  it("dates a page by its file whatever its source key", async () => {
    const pages = [{slugs: ["home"], absolutePath: "content/en/home.mdx", data: {type: "content"}}];

    expect(await datePages({pages, lang: "en", lastModified})).toEqual([{lang: "en", slugs: ["home"], lastModified: date}]);
  });

  it("fails when no page gets a date", async () => {
    const pages = [
      {slugs: ["new"], absolutePath: "content/en/new.mdx", data: {type: "docs"}},
      {slugs: ["api", "list"], data: {type: "api"}},
    ];

    await expect(datePages({pages, lang: "en", lastModified})).rejects.toThrow(/No page got a sitemap date/u);
  });

  it("passes when only another language's pages have dates", async () => {
    const pagesByLanguage = [
      {lang: "en", pages: [{slugs: ["home"], absolutePath: "content/en/home.mdx", data: {type: "docs"}}]},
      {lang: "de", pages: [{slugs: ["new"], absolutePath: "content/de/new.mdx", data: {type: "docs"}}]},
    ];

    expect(await dateLanguagePages({pagesByLanguage, lastModified})).toEqual([
      {lang: "en", slugs: ["home"], lastModified: date},
      {lang: "de", slugs: ["new"], lastModified: undefined},
    ]);
  });

  it("fails when no page in any language gets a date", async () => {
    const pagesByLanguage = [
      {lang: "en", pages: [{slugs: ["new"], absolutePath: "content/en/new.mdx", data: {type: "docs"}}]},
      {lang: "de", pages: [{slugs: ["new"], absolutePath: "content/de/new.mdx", data: {type: "docs"}}]},
    ];

    await expect(dateLanguagePages({pagesByLanguage, lastModified})).rejects.toThrow(/No page got a sitemap date/u);
  });
});
