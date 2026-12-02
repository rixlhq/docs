import {describe, expect, it} from "vite-plus/test";
import {buildSocialMeta} from "@/lib/social-meta";

const meta = buildSocialMeta({
  socialTitle: "Billing Overview",
  description: "Plans and invoices.",
  imageUrl: "https://developers.rixl.com/en/og/home/billing/overview/image.png",
  pageUrl: "https://developers.rixl.com/en/home/billing/overview",
});

function content(key: string) {
  return meta.find((tag) => ("property" in tag ? tag.property : tag.name) === key)?.content;
}

describe("buildSocialMeta", () => {
  it("carries the four properties ogp.me requires", () => {
    expect(content("og:title")).toBe("Billing Overview");
    expect(content("og:type")).toBe("article");
    expect(content("og:image")).toBe("https://developers.rixl.com/en/og/home/billing/overview/image.png");
    expect(content("og:url")).toBe("https://developers.rixl.com/en/home/billing/overview");
  });

  it("states the image size and describes it by the page title", () => {
    expect(content("og:image:width")).toBe("1200");
    expect(content("og:image:height")).toBe("630");
    expect(content("og:image:alt")).toBe("Billing Overview");
  });

  it("gives Twitter the same card", () => {
    expect(content("twitter:card")).toBe("summary_large_image");
    expect(content("twitter:image")).toBe(content("og:image"));
  });
});
