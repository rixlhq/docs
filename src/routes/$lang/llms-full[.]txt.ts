import {createFileRoute} from "@tanstack/react-router";

export const Route = createFileRoute("/$lang/llms-full.txt")({
  server: {
    handlers: {
      GET: async ({params}) => {
        const {createLlmsFullResponse} = await import("@/lib/llms.server");
        return createLlmsFullResponse(params.lang);
      },
    },
  },
});
