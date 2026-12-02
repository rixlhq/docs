import {createFileRoute} from "@tanstack/react-router";
import {routeLanguage} from "@/lib/locale-path";

export const Route = createFileRoute("/{-$lang}/llms.txt")({
  server: {
    handlers: {
      GET: async ({params}) => {
        const {createLlmsIndexResponse} = await import("@/lib/llms.server");
        return createLlmsIndexResponse(routeLanguage(params.lang));
      },
    },
  },
});
