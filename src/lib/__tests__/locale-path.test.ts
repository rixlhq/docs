import * as fc from "fast-check";
import {describe, expect, it} from "vite-plus/test";
import {docsPagePath, isTranslationLanguage, localizePath, pathLanguage, routeLanguage, stripLanguagePrefix} from "@/lib/locale-path";

describe("localizePath", () => {
  it("leaves an English path unprefixed", () => {
    expect(localizePath("en", "/home/billing")).toBe("/home/billing");
  });

  it("prefixes another language's path with the language", () => {
    expect(localizePath("de", "/home/billing")).toBe("/de/home/billing");
  });

  it("gives another language's root without a trailing slash", () => {
    expect(localizePath("de", "/")).toBe("/de");
  });

  it("[property] an English path is unchanged and a translated one ends with it", () => {
    const pathArbitrary = fc.array(fc.stringMatching(/^[a-z0-9-]+$/u), {minLength: 1}).map((parts) => `/${parts.join("/")}`);
    fc.assert(
      fc.property(pathArbitrary, (pagePath) => {
        expect(localizePath("en", pagePath)).toBe(pagePath);
        expect(localizePath("de", pagePath)).toBe(`/de${pagePath}`);
      })
    );
  });
});

describe("docsPagePath", () => {
  it("joins the slugs under the language's prefix", () => {
    expect([docsPagePath("en", ["home", "billing"]), docsPagePath("de", ["home"])]).toEqual(["/home/billing", "/de/home"]);
  });
});

describe("isTranslationLanguage", () => {
  it.each([
    ["en", false],
    ["home", false],
    ["", false],
  ])("is %s a translation: %s", (lang, expected) => {
    expect(isTranslationLanguage(lang)).toBe(expected);
  });
});

describe("routeLanguage", () => {
  it("reads an absent language segment as English", () => {
    expect([routeLanguage(undefined), routeLanguage("de")]).toEqual(["en", "de"]);
  });
});

describe("stripLanguagePrefix", () => {
  it("keeps an English URL, whose first segment is a page section", () => {
    expect(stripLanguagePrefix("/home/billing?q=1#top")).toBe("/home/billing?q=1#top");
  });

  it("keeps the old /en prefix, which is not a translation", () => {
    expect(stripLanguagePrefix("/en/home")).toBe("/en/home");
  });
});

describe("pathLanguage", () => {
  it("reads an unprefixed page URL as English", () => {
    expect([pathLanguage("/home/billing"), pathLanguage("/api"), pathLanguage("/")]).toEqual(["en", "en", "en"]);
  });
});
