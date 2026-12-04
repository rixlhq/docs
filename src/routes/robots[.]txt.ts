import {createFileRoute} from "@tanstack/react-router";
import {ARD_MANIFEST_PATH} from "@/lib/ard";
import {getBaseUrl} from "@/lib/base-url";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () => {
        const baseUrl = getBaseUrl();
        const sitemapUrl = new URL("/sitemap.xml", baseUrl).toString();
        const ardUrl = new URL(ARD_MANIFEST_PATH, baseUrl).toString();

        const robots = `User-agent: *
Allow: /

Sitemap: ${sitemapUrl}
Agentmap: ${ardUrl}`;

        return new Response(robots, {
          headers: {
            "Content-Type": "text/plain",
          },
        });
      },
    },
  },
});
