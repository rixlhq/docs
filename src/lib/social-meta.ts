import {OG_IMAGE_SIZE} from "@/lib/images";
import {SITE_NAME} from "@/lib/page-meta";

interface SocialMetaInput {
  socialTitle: string;
  description?: string;
  imageUrl: string;
  pageUrl: string;
}

/** Open Graph and Twitter card tags. og:title, og:type, og:image and og:url are the four ogp.me requires. */
export function buildSocialMeta({socialTitle, description, imageUrl, pageUrl}: SocialMetaInput) {
  return [
    {property: "og:title", content: socialTitle},
    {property: "og:description", content: description},
    {property: "og:type", content: "article"},
    {property: "og:url", content: pageUrl},
    {property: "og:image", content: imageUrl},
    {property: "og:image:width", content: String(OG_IMAGE_SIZE.width)},
    {property: "og:image:height", content: String(OG_IMAGE_SIZE.height)},
    {property: "og:image:alt", content: socialTitle},
    {property: "og:site_name", content: SITE_NAME},
    {name: "twitter:card", content: "summary_large_image"},
    {name: "twitter:title", content: socialTitle},
    {name: "twitter:description", content: description},
    {name: "twitter:image", content: imageUrl},
  ];
}
