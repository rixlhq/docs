import {createFileRoute} from "@tanstack/react-router";
import {routeLanguage} from "@/lib/locale-path";

export const Route = createFileRoute("/{-$lang}/llms-full.txt")({
  server: {
    handlers: {
      GET: async ({params}) => {
        const {createLlmsFullResponse} = await import("@/lib/llms.server");
        return createLlmsFullResponse(routeLanguage(params.lang));
      },
    },
  },
});
