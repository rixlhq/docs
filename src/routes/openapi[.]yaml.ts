import {createFileRoute} from "@tanstack/react-router";
import {stringify} from "yaml";
import {getPublishedSpec} from "@/lib/openapi.server";

export const Route = createFileRoute("/openapi.yaml")({
  server: {
    handlers: {
      GET: async () =>
        new Response(stringify(await getPublishedSpec()), {
          headers: {"Content-Type": "application/yaml; charset=utf-8"},
        }),
    },
  },
});
