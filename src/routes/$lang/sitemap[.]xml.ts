import {createFileRoute, notFound} from "@tanstack/react-router";
import {i18n} from "@/lib/i18n";
import {sitemapLanguages} from "@/lib/sitemap-xml";

export const Route = createFileRoute("/$lang/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({params}) => {
        // English is listed by /sitemap-en.xml: a sitemap only covers URLs under its own folder.
        if (params.lang === i18n.defaultLanguage || !sitemapLanguages.includes(params.lang)) throw notFound();
        const {localeSitemapResponse} = await import("@/lib/sitemap.server");
        return localeSitemapResponse(params.lang);
      },
    },
  },
});
