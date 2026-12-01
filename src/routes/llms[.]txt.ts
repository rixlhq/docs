import {createFileRoute} from "@tanstack/react-router";
import {i18n} from "@/lib/i18n";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () => {
        const {createLlmsIndexResponse} = await import("@/lib/llms.server");
        return createLlmsIndexResponse(i18n.defaultLanguage);
      },
    },
  },
});
