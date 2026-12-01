import fs from "node:fs/promises";
import path from "node:path";
import {openapiSource} from "fumadocs-openapi/server";
import {openapi} from "../../src/lib/openapi.server.ts";
import {openApiPagesOptions} from "../../src/lib/openapi-pages.ts";
import {localeSitemapPath, sitemapLanguages} from "../../src/lib/sitemap-xml.ts";

const SITEMAP_INDEX_PATH = "/sitemap.xml";

export interface DocsPrerenderPages {
  docs: string[];
  markdown: string[];
  og: string[];
  llms: string[];
}

interface CollectDocsPrerenderPagesOptions {
  contentDir: string;
  supportedLanguages: readonly string[];
  defaultLanguage: string;
}

export async function collectDocsPrerenderPages({
  contentDir,
  supportedLanguages,
  defaultLanguage,
}: CollectDocsPrerenderPagesOptions): Promise<DocsPrerenderPages> {
  const supportedLanguageSet = new Set(supportedLanguages);
  const {docsPages, langs} = await collectDocsFromContentDir(contentDir, supportedLanguageSet);
  await collectOpenApiPages(docsPages, langs, supportedLanguageSet);
  addFallbackPages(docsPages, langs, defaultLanguage);
  const {ogPages, markdownPages} = buildDerivedPages(docsPages);
  const llmsPages = buildLlmsPages(langs, defaultLanguage);
  const sort = (value: Set<string>) => Array.from(value).sort((a, b) => a.localeCompare(b));
  return {
    docs: sort(docsPages),
    markdown: sort(markdownPages),
    og: sort(ogPages),
    llms: sort(llmsPages),
  };
}

async function collectDocsFromContentDir(contentDir: string, supportedLanguageSet: Set<string>) {
  const docsPages = new Set<string>();
  const langs = new Set<string>();

  await walkDocs({
    dir: contentDir,
    contentDir,
    supportedLanguageSet,
    docsPages,
    langs,
  });

  return {docsPages, langs};
}

type WalkDocsOptions = {
  dir: string;
  contentDir: string;
  supportedLanguageSet: Set<string>;
  docsPages: Set<string>;
  langs: Set<string>;
};

async function walkDocs({dir, contentDir, supportedLanguageSet, docsPages, langs}: WalkDocsOptions) {
  const entries = await fs.readdir(dir, {withFileTypes: true});

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      await walkDocs({dir: fullPath, contentDir, supportedLanguageSet, docsPages, langs});
      continue;
    }

    if (!isDocEntry(entry)) continue;
    const routeInfo = getDocRouteInfo({contentDir, fullPath, supportedLanguageSet});
    if (!routeInfo) continue;

    langs.add(routeInfo.lang);
    docsPages.add(`/${routeInfo.lang}/${routeInfo.routeSegments.join("/")}`);
  }
}

function isDocEntry(entry: {isFile(): boolean; name: string}) {
  if (!entry.isFile()) return false;
  return entry.name.endsWith(".mdx") || entry.name.endsWith(".md");
}

type DocRouteInfo = {
  lang: string;
  routeSegments: string[];
};

function getDocRouteInfo({
  contentDir,
  fullPath,
  supportedLanguageSet,
}: {
  contentDir: string;
  fullPath: string;
  supportedLanguageSet: Set<string>;
}): DocRouteInfo | null {
  const relativePath = path.relative(contentDir, fullPath).replaceAll(path.sep, "/");
  const noExt = relativePath.replace(/\.(mdx|md)$/u, "");
  const [lang, ...segments] = noExt.split("/");
  if (!lang || !supportedLanguageSet.has(lang) || segments.length === 0) return null;

  const leaf = segments.at(-1);
  const routeSegments = leaf === "index" ? segments.slice(0, -1) : segments;
  if (routeSegments.length === 0) return null;

  return {lang, routeSegments};
}

/** A language's navigation links every default-language page it has no translation of; Fumadocs serves those in English. */
function addFallbackPages(docsPages: Set<string>, langs: Set<string>, defaultLanguage: string) {
  const defaultPrefix = `/${defaultLanguage}/`;
  const defaultPages = [...docsPages].filter((pagePath) => pagePath.startsWith(defaultPrefix));
  for (const lang of langs) {
    if (lang === defaultLanguage) continue;
    for (const pagePath of defaultPages) docsPages.add(`/${lang}/${pagePath.slice(defaultPrefix.length)}`);
  }
}

function buildDerivedPages(docsPages: Set<string>) {
  const ogPages = new Set<string>();
  const markdownPages = new Set<string>();

  for (const pagePath of docsPages) {
    const [, lang, ...slugSegments] = pagePath.split("/");
    if (!lang || slugSegments.length === 0) continue;
    ogPages.add(`/${lang}/og/${slugSegments.join("/")}/image.png`);
    markdownPages.add(`${pagePath}.md`);
  }

  return {ogPages, markdownPages};
}

function buildLlmsPages(langs: Set<string>, defaultLanguage: string) {
  const llmsPages = new Set<string>();
  for (const lang of langs) {
    llmsPages.add(`/${lang}/llms.txt`);
    llmsPages.add(`/${lang}/llms-full.txt`);
  }
  if (langs.has(defaultLanguage)) {
    llmsPages.add("/llms.txt");
    llmsPages.add("/llms-full.txt");
  }
  return llmsPages;
}

async function collectOpenApiPages(docsPages: Set<string>, langs: Set<string>, supportedLanguageSet: Set<string>) {
  // Build once, then localize to every supported language path.
  const openApiPages = await openapiSource(openapi, {
    ...openApiPagesOptions,
    baseDir: "__lang__/api",
  });

  for (const file of openApiPages.files) {
    if (file.type !== "page") continue;
    const noExt = file.path.replace(/\.(mdx|md)$/u, "");

    for (const language of supportedLanguageSet) {
      const localized = noExt.replace(/^__lang__/u, language);
      langs.add(language);
      docsPages.add(`/${localized}`);
    }
  }
}

export function toStaticPages(paths: string[]) {
  return paths.map((pagePath) => ({path: pagePath}));
}

/**
 * The sitemap index and every sitemap it lists, with retries off so a failure fails the build:
 * the prerender never re-runs a retried page (its `seen` set skips the re-queue), so it drops the error.
 */
export function createSitemapPrerenderPages() {
  return [SITEMAP_INDEX_PATH, ...sitemapLanguages.map(localeSitemapPath)].map((pagePath) => ({
    path: pagePath,
    prerender: {retryCount: 0},
  }));
}

interface CreateOgPrerenderPagesOptions {
  ogPaths: string[];
  outputDir: string;
}

export function createOgPrerenderPages({ogPaths, outputDir}: CreateOgPrerenderPagesOptions) {
  return ogPaths.map((pagePath) => ({
    path: pagePath,
    prerender: {
      crawlLinks: false,
      headers: {
        "x-og-prerender": "base64",
      },
      onSuccess: async ({page, html}: {page: {path: string}; html: string}) => {
        const outputPath = path.join(outputDir, page.path.replace(/^\//, ""));
        await fs.mkdir(path.dirname(outputPath), {recursive: true});
        await fs.writeFile(outputPath, Buffer.from(html.trim(), "base64"));
      },
    },
  }));
}

interface CreateRedirectPrerenderPagesOptions {
  paths: string[];
  outputDir: string;
  languages: readonly string[];
}

/**
 * Prerendering a route that redirects follows the redirect and saves the
 * target page's HTML under the redirecting path. That HTML can never hydrate
 * (the client matches the redirect route, not the page), so React re-renders
 * the whole document. Replace it with a real HTTP redirect in `_redirects`,
 * reading the target from the canonical link of the page it landed on.
 */
export function createRedirectPrerenderPages({paths, outputDir, languages}: CreateRedirectPrerenderPagesOptions) {
  const rules = new Map<string, string>();
  const languageSet = new Set(languages);

  return paths.map((pagePath) => ({
    path: pagePath,
    prerender: {
      crawlLinks: false,
      onSuccess: async ({page, html}: {page: {path: string}; html: string}) => {
        const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
        if (!canonical) throw new Error(`Redirect page ${page.path} has no canonical target`);
        rules.set(page.path, keepLanguage(page.path, new URL(canonical).pathname, languageSet));
        await fs.rm(path.join(outputDir, page.path === "/" ? "index.html" : `${page.path.slice(1)}.html`));
        const lines = [...rules].sort(([a], [b]) => a.localeCompare(b)).map(([from, to]) => `${from} ${to} 307`);
        await fs.writeFile(path.join(outputDir, "_redirects"), `${lines.join("\n")}\n`);
      },
    },
  }));
}

/** A fallback page's canonical names the default language; a redirect stays in the language it came from. */
function keepLanguage(from: string, target: string, languages: Set<string>) {
  const [, fromLang] = from.split("/");
  const [, targetLang, ...rest] = target.split("/");
  if (!fromLang || !targetLang || !languages.has(fromLang) || !languages.has(targetLang)) return target;
  return `/${[fromLang, ...rest].join("/")}`;
}
