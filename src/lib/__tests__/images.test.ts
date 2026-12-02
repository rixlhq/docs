import {expect, it} from "vite-plus/test";
import {getPageImage} from "@/lib/images";

it("serves an English page's OG image without a language prefix", () => {
  expect(getPageImage(["home", "billing"], "en").url).toBe("/og/home/billing/image.png");
});

it("serves a translated page's OG image under its language", () => {
  expect(getPageImage(["home"], "de").url).toBe("/de/og/home/image.png");
});
