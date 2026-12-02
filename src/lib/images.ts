import {localizePath} from "./locale-path.ts";

export const OG_IMAGE_SIZE = {width: 1200, height: 630} as const;

export function getPageImage(slugs: string[], lang: string) {
  const segments = [...slugs, "image.png"];

  return {
    segments,
    url: localizePath(lang, `/og/${segments.join("/")}`),
  };
}
