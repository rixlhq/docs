import {i18n} from "./i18n.ts";

// Google ignores <priority>; other crawlers read it. The default language
// outranks every translation, so none of them crawls a copy first.
const PRIORITY = {
  primary: {home: "1.0", page: "0.8"},
  translation: {home: "0.5", page: "0.4"},
} as const;

const HOME_SLUG = "home";

export interface SitemapPage {
  lang: string;
  slugs: string[];
}

function pagePath({lang, slugs}: SitemapPage) {
  return `/${lang}/${slugs.join("/")}`;
}

export function localeSitemapPath(lang: string) {
  return `/${lang}/sitemap.xml`;
}

export function sitemapPriority(page: SitemapPage) {
  const tier = page.lang === i18n.defaultLanguage ? PRIORITY.primary : PRIORITY.translation;
  return page.slugs.join("/") === HOME_SLUG ? tier.home : tier.page;
}

function buildAlternateLinks(slugs: string[], baseUrl: URL) {
  return [...i18n.languages, "x-default"]
    .map((hreflang) => {
      const lang = hreflang === "x-default" ? i18n.defaultLanguage : hreflang;
      const href = new URL(pagePath({lang, slugs}), baseUrl).toString();
      return `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}" />`;
    })
    .join("\n    ");
}

export function buildLocaleSitemap({pages, lang, baseUrl}: {pages: SitemapPage[]; lang: string; baseUrl: URL}) {
  const entries = pages
    .filter((page) => page.lang === lang)
    .map(
      (page) => `
  <url>
    <loc>${new URL(pagePath(page), baseUrl).toString()}</loc>
    ${buildAlternateLinks(page.slugs, baseUrl)}
    <changefreq>weekly</changefreq>
    <priority>${sitemapPriority(page)}</priority>
  </url>`
    );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join("")}
</urlset>`;
}

/** The default language first, then every translation. */
export function buildSitemapIndex(baseUrl: URL) {
  const languages = [i18n.defaultLanguage, ...i18n.languages.filter((lang) => lang !== i18n.defaultLanguage)];
  const entries = languages.map(
    (lang) => `  <sitemap>\n    <loc>${new URL(localeSitemapPath(lang), baseUrl).toString()}</loc>\n  </sitemap>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</sitemapindex>`;
}

export function xmlResponse(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
