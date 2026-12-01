import {createFileRoute, notFound} from "@tanstack/react-router";
import {getBaseUrl} from "@/lib/base-url";
import {i18n} from "@/lib/i18n";
import {buildLocaleSitemap, xmlResponse} from "@/lib/sitemap-xml";

export const Route = createFileRoute("/$lang/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({params}) => {
        if (!(i18n.languages as readonly string[]).includes(params.lang)) throw notFound();
        const {source} = await import("@/lib/source.server");
        const pages = source.getPages(params.lang).map((page) => ({lang: params.lang, slugs: page.slugs}));
        return xmlResponse(buildLocaleSitemap({pages, lang: params.lang, baseUrl: getBaseUrl()}));
      },
    },
  },
});
