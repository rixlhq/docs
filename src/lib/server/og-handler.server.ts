import "@tanstack/react-start/server-only";
import fs from "node:fs/promises";
import path from "node:path";
import {generateOGImage} from "@/lib/og.server";
import {routeLanguage} from "@/lib/locale-path";
import {source} from "@/lib/source.server";
import {notFound} from "@tanstack/react-router";
import {createElement} from "react";

const wordmarkPath = path.join(process.cwd(), "public/logos/rixl-wordmark.svg");
const wordmarkSvg = (await fs.readFile(wordmarkPath, "utf8")).replace("currentColor", "#fff");
const wordmarkDataUri = `data:image/svg+xml;base64,${Buffer.from(wordmarkSvg).toString("base64")}`;

export const ogImageHandler = async ({params, request}: {params: {lang?: string; _splat?: string}; request: Request}) => {
  const splat = params._splat || "";
  const segments = splat.split("/");
  if (segments[segments.length - 1] === "image.png") {
    segments.pop();
  }

  const page = source.getPage(segments, routeLanguage(params.lang));

  if (!page) {
    throw notFound();
  }

  const image = await generateOGImage(page, {
    icon: createElement("img", {
      src: wordmarkDataUri,
      alt: "Rixl",
      width: 360,
      height: 60,
      style: {height: 60, width: 360},
    }),
  });

  if (request.headers.get("x-og-prerender") === "base64") {
    const base64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    return new Response(base64, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  }

  return image;
};
