import {createFileRoute, notFound} from "@tanstack/react-router";
import {getBaseUrl} from "@/lib/base-url";
import {i18n} from "@/lib/i18n";
import {buildLocaleSitemap, datePages, sitemapLanguages, xmlResponse} from "@/lib/sitemap-xml";
import {listTranslatedPages} from "@/lib/translations";

export const Route = createFileRoute("/$lang/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({params}) => {
        if (!sitemapLanguages.includes(params.lang)) throw notFound();
        const [{source}, {pageLastModified}] = await Promise.all([import("@/lib/source.server"), import("@/lib/git-last-modified.server")]);
        const lastModified = await pageLastModified(process.cwd());
        const datedByLanguage = await Promise.all(
          sitemapLanguages.map((lang) =>
            datePages({pages: listTranslatedPages(source, {lang, fallbackLanguage: i18n.defaultLanguage}), lang, lastModified})
          )
        );
        return xmlResponse(buildLocaleSitemap({pages: datedByLanguage.flat(), lang: params.lang, baseUrl: getBaseUrl()}));
      },
    },
  },
});
