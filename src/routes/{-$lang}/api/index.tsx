import {createFileRoute, redirect} from "@tanstack/react-router";
import {routeLanguage} from "@/lib/locale-path";
import {getApiEntrySlug} from "@/lib/server/docs-loader";

export const Route = createFileRoute("/{-$lang}/api/")({
  beforeLoad: async ({params}) => {
    const splat = await getApiEntrySlug({data: {lang: routeLanguage(params.lang)}});
    throw redirect({
      to: "/{-$lang}/$",
      params: {
        lang: params.lang,
        _splat: splat,
      },
    });
  },
});
