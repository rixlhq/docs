import {createFileRoute} from "@tanstack/react-router";

export const Route = createFileRoute("/$lang/llms.txt")({
  server: {
    handlers: {
      GET: async ({params}) => {
        const {createLlmsIndexResponse} = await import("@/lib/llms.server");
        return createLlmsIndexResponse(params.lang);
      },
    },
  },
});
