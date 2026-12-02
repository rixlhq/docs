import "@tanstack/react-start/server-only";
import {getBaseUrl} from "@/lib/base-url";
import {pageLastModified} from "@/lib/git-last-modified.server";
import {i18n} from "@/lib/i18n";
import {buildLocaleSitemap, dateLanguagePages, sitemapLanguages, xmlResponse} from "@/lib/sitemap-xml";
import {source} from "@/lib/source.server";
import {listTranslatedPages} from "@/lib/translations";

export async function localeSitemapResponse(lang: string) {
  const pages = await dateLanguagePages({
    pagesByLanguage: sitemapLanguages.map((sitemapLanguage) => ({
      lang: sitemapLanguage,
      pages: listTranslatedPages(source, {lang: sitemapLanguage, fallbackLanguage: i18n.defaultLanguage}),
    })),
    lastModified: await pageLastModified(process.cwd()),
  });
  return xmlResponse(buildLocaleSitemap({pages, lang, baseUrl: getBaseUrl()}));
}
