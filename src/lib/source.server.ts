import "@tanstack/react-start/server-only";
import {loader} from "fumadocs-core/source";
import * as icons from "lucide-static";
import {docs} from "@/lib/docs";
import {i18n} from "@/lib/i18n";
import {createElement} from "react";
import {openapiSource} from "fumadocs-openapi/server";
import {openapi} from "@/lib/openapi.server";
import {openApiPagesOptions} from "@/lib/openapi-pages";

const openApi = await openapiSource(openapi, {
  ...openApiPagesOptions,
  baseDir: "api",
});

export const source = loader(
  {
    docs: docs.toFumadocsSource(),
    api: openApi,
  },
  {
    i18n,
    baseUrl: "/",
    plugins: [openapi.loaderPlugin()],
    icon(icon) {
      if (icon && icon in icons) return createElement(icons[icon as keyof typeof icons]);
    },
  }
);
