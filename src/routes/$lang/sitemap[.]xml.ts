import {createFileRoute, notFound} from "@tanstack/react-router";
import {getBaseUrl} from "@/lib/base-url";
import {i18n} from "@/lib/i18n";
import {buildLocaleSitemap, dateLanguagePages, sitemapLanguages, xmlResponse} from "@/lib/sitemap-xml";
import {listTranslatedPages} from "@/lib/translations";

export const Route = createFileRoute("/$lang/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({params}) => {
        if (!sitemapLanguages.includes(params.lang)) throw notFound();
        const [{source}, {pageLastModified}] = await Promise.all([import("@/lib/source.server"), import("@/lib/git-last-modified.server")]);
        const pages = await dateLanguagePages({
          pagesByLanguage: sitemapLanguages.map((lang) => ({
            lang,
            pages: listTranslatedPages(source, {lang, fallbackLanguage: i18n.defaultLanguage}),
          })),
          lastModified: await pageLastModified(process.cwd()),
        });
        return xmlResponse(buildLocaleSitemap({pages, lang: params.lang, baseUrl: getBaseUrl()}));
      },
    },
  },
});
