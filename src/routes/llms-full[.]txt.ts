import {createFileRoute} from "@tanstack/react-router";
import {i18n} from "@/lib/i18n";

export const Route = createFileRoute("/llms-full.txt")({
  server: {
    handlers: {
      GET: async () => {
        const {createLlmsFullResponse} = await import("@/lib/llms.server");
        return createLlmsFullResponse(i18n.defaultLanguage);
      },
    },
  },
});
