export const OG_IMAGE_SIZE = {width: 1200, height: 630} as const;

export function getPageImage(slugs: string[], locale?: string) {
  const segments = [...slugs, "image.png"];
  const lang = locale ?? "en";

  return {
    segments,
    url: `/${lang}/og/${segments.join("/")}`,
  };
}
