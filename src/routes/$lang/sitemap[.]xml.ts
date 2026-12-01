import {createFileRoute, notFound} from "@tanstack/react-router";
import {getBaseUrl} from "@/lib/base-url";
import {buildLocaleSitemap, datePages, sitemapLanguages, xmlResponse} from "@/lib/sitemap-xml";

export const Route = createFileRoute("/$lang/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({params}) => {
        if (!sitemapLanguages.includes(params.lang)) throw notFound();
        const [{source}, {pageLastModified}] = await Promise.all([import("@/lib/source.server"), import("@/lib/git-last-modified.server")]);
        const pages = await datePages({
          pages: source.getPages(params.lang),
          lang: params.lang,
          lastModified: await pageLastModified(process.cwd()),
        });
        return xmlResponse(buildLocaleSitemap({pages, lang: params.lang, baseUrl: getBaseUrl()}));
      },
    },
  },
});
