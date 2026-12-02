import {i18n} from "./i18n.ts";
import {docsPagePath, localizePath} from "./locale-path.ts";

// Google ignores <priority>; other crawlers read it. The default language
// outranks every translation, so none of them crawls a copy first.
const PRIORITY = {
  primary: {home: "1.0", page: "0.8"},
  translation: {home: "0.5", page: "0.4"},
} as const;

const HOME_SLUG = "home";

// A sitemap may only list URLs under its own folder, so the unprefixed English
// pages need a sitemap at the root; every other language keeps its own under
// its prefix.
const DEFAULT_LANGUAGE_SITEMAP_PATH = `/sitemap-${i18n.defaultLanguage}.xml`;

export interface SitemapPage {
  lang: string;
  slugs: string[];
  lastModified?: Date;
}

/** The languages that get a sitemap, the default first: the index, the `/$lang/sitemap.xml` route and the prerender list all read it. */
export const sitemapLanguages: readonly string[] = [
  i18n.defaultLanguage,
  ...i18n.languages.filter((lang) => lang !== i18n.defaultLanguage),
];

function pagePath({lang, slugs}: SitemapPage) {
  return docsPagePath(lang, slugs);
}

export function localeSitemapPath(lang: string) {
  return lang === i18n.defaultLanguage ? DEFAULT_LANGUAGE_SITEMAP_PATH : localizePath(lang, "/sitemap.xml");
}

export function sitemapPriority(page: SitemapPage) {
  const tier = page.lang === i18n.defaultLanguage ? PRIORITY.primary : PRIORITY.translation;
  return slugsKey(page.slugs) === HOME_SLUG ? tier.home : tier.page;
}

function slugsKey(slugs: string[]) {
  return slugs.join("/");
}

function languagesBySlugs(pages: SitemapPage[]) {
  const languages = new Map<string, string[]>();
  for (const {lang, slugs} of pages) languages.set(slugsKey(slugs), [...(languages.get(slugsKey(slugs)) ?? []), lang]);
  return languages;
}

function buildAlternateLinks(slugs: string[], languages: string[], baseUrl: URL) {
  const hreflangs = languages.includes(i18n.defaultLanguage) ? [...languages, "x-default"] : languages;
  return hreflangs
    .map((hreflang) => {
      const lang = hreflang === "x-default" ? i18n.defaultLanguage : hreflang;
      const href = new URL(pagePath({lang, slugs}), baseUrl).toString();
      return `<xhtml:link rel="alternate" hreflang="${hreflang}" href="${href}" />`;
    })
    .join("\n    ");
}

/** `pages` holds every language's own pages: `lang`'s become entries, the rest their alternates. */
export function buildLocaleSitemap({pages, lang, baseUrl}: {pages: SitemapPage[]; lang: string; baseUrl: URL}) {
  const alternates = languagesBySlugs(pages);
  const entries = pages
    .filter((page) => page.lang === lang)
    .map(
      (page) => `
  <url>
    <loc>${new URL(pagePath(page), baseUrl).toString()}</loc>${
      page.lastModified
        ? `
    <lastmod>${page.lastModified.toISOString()}</lastmod>`
        : ""
    }
    <changefreq>weekly</changefreq>
    <priority>${sitemapPriority(page)}</priority>
    ${buildAlternateLinks(page.slugs, alternates.get(slugsKey(page.slugs)) ?? [], baseUrl)}
  </url>`
    );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${entries.join("")}
</urlset>`;
}

export function buildSitemapIndex(baseUrl: URL) {
  const entries = sitemapLanguages.map(
    (lang) => `  <sitemap>\n    <loc>${new URL(localeSitemapPath(lang), baseUrl).toString()}</loc>\n  </sitemap>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</sitemapindex>`;
}

/** A page from the Fumadocs source: `data.type` is the `multiple()` key, `"docs"` for files under `content/`. */
interface SourcePage {
  slugs: string[];
  absolutePath?: string;
  data: {type?: string};
}

/** Dates one language's pages; see `dateLanguagePages`. */
export function datePages({
  pages,
  lang,
  lastModified,
}: {
  pages: SourcePage[];
  lang: string;
  lastModified: (file: string) => Promise<Date | undefined>;
}): Promise<SitemapPage[]> {
  return dateLanguagePages({pagesByLanguage: [{lang, pages}], lastModified});
}

/**
 * Dates each page that has a file; fails when a content page has no file, or when no page in any language gets a date,
 * so a broken lookup can't ship an undated sitemap while a language whose pages aren't committed yet still builds.
 */
export async function dateLanguagePages({
  pagesByLanguage,
  lastModified,
}: {
  pagesByLanguage: Array<{lang: string; pages: SourcePage[]}>;
  lastModified: (file: string) => Promise<Date | undefined>;
}): Promise<SitemapPage[]> {
  const dated = await Promise.all(
    pagesByLanguage.flatMap(({lang, pages}) =>
      pages.map(async ({slugs, absolutePath, data}) => {
        if (data.type === "docs" && !absolutePath)
          throw new Error(`Content page ${pagePath({lang, slugs})} has no file path, so it can't get a sitemap date.`);
        return {lang, slugs, lastModified: absolutePath ? await lastModified(absolutePath) : undefined};
      })
    )
  );
  if (dated.length && !dated.some((page) => page.lastModified)) {
    throw new Error("No page got a sitemap date: the page file paths don't match git's.");
  }
  return dated;
}

export function xmlResponse(body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
