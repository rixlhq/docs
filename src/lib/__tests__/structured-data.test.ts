import {describe, expect, it} from "vite-plus/test";
import {buildDocBreadcrumbs, buildDocPageStructuredData, buildSiteStructuredData} from "@/lib/structured-data";

const baseUrl = new URL("https://developers.rixl.com");
const titles: Record<string, string> = {home: "Home", "home/billing": "Billing"};

function crumbs(slugs: string[], pageTitle = "Page") {
  return buildDocBreadcrumbs({slugs, lang: "en", baseUrl, pageTitle, getTitle: (prefix) => titles[prefix.join("/")]});
}

function pageGraph(overrides: Partial<Parameters<typeof buildDocPageStructuredData>[0]> = {}) {
  return buildDocPageStructuredData(
    {
      url: "https://developers.rixl.com/en/home/billing/overview",
      title: "Billing Overview",
      description: "Plans and invoices.",
      imageUrl: "https://developers.rixl.com/en/og/home/billing/overview/image.png",
      lang: "en",
      isApiReference: false,
      breadcrumbs: crumbs(["home", "billing", "overview"], "Billing Overview"),
      ...overrides,
    },
    baseUrl
  )["@graph"] as Array<Record<string, unknown>>;
}

describe("buildSiteStructuredData", () => {
  it("names rixl.com's organization as publisher, by the same @id rixl.com uses", () => {
    const [website, organization] = buildSiteStructuredData(baseUrl)["@graph"];
    expect(website).toMatchObject({
      "@type": "WebSite",
      url: "https://developers.rixl.com/",
      publisher: {"@id": "https://rixl.com/#organization"},
    });
    expect(organization).toMatchObject({"@type": "Organization", "@id": "https://rixl.com/#organization"});
  });
});

describe("buildDocBreadcrumbs", () => {
  it("lists each ancestor page, then the page under its readable title", () => {
    expect(crumbs(["home", "billing", "overview"], "Billing Overview")).toEqual([
      {name: "Home", url: "https://developers.rixl.com/en/home"},
      {name: "Billing", url: "https://developers.rixl.com/en/home/billing"},
      {name: "Billing Overview", url: "https://developers.rixl.com/en/home/billing/overview"},
    ]);
  });

  it("leaves out an ancestor folder that has no page", () => {
    expect(crumbs(["api", "videos", "list"]).map((crumb) => crumb.url)).toEqual(["https://developers.rixl.com/en/api/videos/list"]);
  });
});

describe("buildDocPageStructuredData", () => {
  it("describes a guide as a TechArticle of the docs site", () => {
    expect(pageGraph()[0]).toMatchObject({
      "@type": "TechArticle",
      headline: "Billing Overview",
      description: "Plans and invoices.",
      inLanguage: "en",
      isPartOf: {"@id": "https://developers.rixl.com/#website"},
      publisher: {"@id": "https://rixl.com/#organization"},
    });
  });

  it("describes an API operation page as an APIReference", () => {
    expect(pageGraph({isApiReference: true})[0]?.["@type"]).toBe("APIReference");
  });

  it("numbers the breadcrumb trail from 1", () => {
    const list = pageGraph()[1] as {"@type": string; itemListElement: Array<{position: number}>};
    expect(list["@type"]).toBe("BreadcrumbList");
    expect(list.itemListElement.map((item) => item.position)).toEqual([1, 2, 3]);
  });

  it("adds no breadcrumb list for a page with no ancestors", () => {
    expect(pageGraph({breadcrumbs: crumbs(["home"])})).toHaveLength(1);
  });

  it("leaves description out rather than empty", () => {
    expect(pageGraph({description: undefined})[0]).not.toHaveProperty("description");
  });
});
