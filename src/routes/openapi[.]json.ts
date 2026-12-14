import {createFileRoute} from "@tanstack/react-router";
import {getPublishedSpec} from "@/lib/openapi.server";

export const Route = createFileRoute("/openapi.json")({
  server: {
    handlers: {
      GET: async () =>
        new Response(`${JSON.stringify(await getPublishedSpec(), null, 2)}\n`, {
          headers: {"Content-Type": "application/json; charset=utf-8"},
        }),
    },
  },
});
