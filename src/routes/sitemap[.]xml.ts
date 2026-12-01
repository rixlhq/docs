import {createFileRoute} from "@tanstack/react-router";
import {getBaseUrl} from "@/lib/base-url";
import {buildSitemapIndex, xmlResponse} from "@/lib/sitemap-xml";

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () => xmlResponse(buildSitemapIndex(getBaseUrl())),
    },
  },
});
