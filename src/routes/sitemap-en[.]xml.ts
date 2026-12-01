import {createFileRoute} from "@tanstack/react-router";
import {i18n} from "@/lib/i18n";

export const Route = createFileRoute("/sitemap-en.xml")({
  server: {
    handlers: {
      GET: async () => {
        const {localeSitemapResponse} = await import("@/lib/sitemap.server");
        return localeSitemapResponse(i18n.defaultLanguage);
      },
    },
  },
});
