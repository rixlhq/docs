import {defineI18n} from "fumadocs-core/i18n";
import {loader} from "fumadocs-core/source";
import {describe, expect, it} from "vite-plus/test";
import {getContentLanguage, listTranslatedPages} from "@/lib/translations";

// A partly translated second language: German has `a` only.
const i18n = defineI18n({defaultLanguage: "en", languages: ["en", "de"], fallbackLanguage: "en", parser: "dir"});
const page = (path: string) => ({type: "page" as const, path, data: {title: path}});
const source = loader({
  i18n,
  baseUrl: "/",
  source: {files: [page("en/a.mdx"), page("en/b.mdx"), page("de/a.mdx"), page("api/x.mdx")]},
});

function contentLanguage(slugs: string[], lang: string) {
  const found = source.getPage(slugs, lang);
  if (!found) throw new Error(`no page ${slugs.join("/")} in ${lang}`);
  return getContentLanguage(source, found, "en");
}

describe("getContentLanguage", () => {
  it.each([
    [["a"], "de", "de"],
    [["b"], "de", "en"],
    [["api", "x"], "de", "en"],
    [["b"], "en", "en"],
  ])("gives %o served in %s the content language %s", (slugs, lang, expected) => {
    expect(contentLanguage(slugs, lang)).toBe(expected);
  });
});

describe("listTranslatedPages", () => {
  it.each([
    ["en", ["a", "b", "api/x"]],
    ["de", ["a"]],
  ])("keeps only the pages %s has its own content for", (lang, expected) => {
    const pages = listTranslatedPages(source, {lang, fallbackLanguage: "en"});
    expect(pages.map((found) => found.slugs.join("/"))).toEqual(expected);
  });
});
