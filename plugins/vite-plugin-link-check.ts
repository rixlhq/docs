import type {Plugin} from "vite";
import fs from "node:fs/promises";
import path from "node:path";
import {type FileObject, printErrors, validateFiles, type ScanResult} from "next-validate-link";
import {getPageImage} from "../src/lib/images.ts";
import {docsPagePath, localizePath} from "../src/lib/locale-path.ts";
import {localeSitemapPath} from "../src/lib/sitemap-xml.ts";

interface DocFile {
  path: string;
  content: string;
  url: string;
  lang: string;
  slugs: string[];
}

function normalizeHeading(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[`*_~()[\]{}<>!?.,:;"'|/\\]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function extractHeadings(markdown: string): string[] {
  const cleaned = markdown.replace(/```[\s\S]*?```/g, "");
  const counts = new Map<string, number>();
  const headings: string[] = [];
  const regex = /^#{1,6}\s+(.+)$/gm;

  for (const match of cleaned.matchAll(regex)) {
    const heading = normalizeHeading(match[1] ?? "");
    if (!heading) continue;

    const count = counts.get(heading) ?? 0;
    counts.set(heading, count + 1);
    headings.push(count === 0 ? heading : `${heading}-${count}`);
  }

  return headings;
}

function toPage(contentPath: string, filePath: string) {
  const relativePath = path.relative(contentPath, filePath).replaceAll(path.sep, "/");
  const noExt = relativePath.replace(/\.(mdx|md)$/u, "");
  const [lang = "", ...slugs] = noExt.split("/").filter(Boolean);
  if (slugs.at(-1) === "index") {
    slugs.pop();
  }
  return {lang, slugs, url: docsPagePath(lang, slugs)};
}

async function walkMarkdownFiles(contentPath: string): Promise<string[]> {
  const files: string[] = [];

  async function walk(dir: string) {
    const entries = await fs.readdir(dir, {withFileTypes: true});
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith(".md") && !entry.name.endsWith(".mdx")) continue;
      files.push(fullPath);
    }
  }

  await walk(contentPath);
  return files;
}

async function collectDocs(root: string): Promise<DocFile[]> {
  const contentPath = path.resolve(root, "content");
  const files = await walkMarkdownFiles(contentPath);
  const docs = await Promise.all(
    files.map(async (filePath) => ({
      path: filePath,
      content: await fs.readFile(filePath, "utf8"),
      ...toPage(contentPath, filePath),
    }))
  );

  return docs.filter((doc) => doc.slugs.length > 0);
}

function addPage(urls: ScanResult["urls"], {lang, slugs}: {lang: string; slugs: string[]}, hashes: string[]) {
  const url = docsPagePath(lang, slugs);
  urls.set(url, hashes.length > 0 ? {hashes} : {});
  urls.set(`${url}.md`, {});
  urls.set(getPageImage(slugs, lang).url, {});
}

function createScannedPages(docs: DocFile[], defaultLanguage: string): ScanResult {
  const urls: ScanResult["urls"] = new Map();
  const languages = new Set<string>();
  const defaultPages: {slugs: string[]; hashes: string[]}[] = [];

  for (const doc of docs) {
    languages.add(doc.lang);
    const hashes = extractHeadings(doc.content);
    addPage(urls, doc, hashes);
    if (doc.lang === defaultLanguage) defaultPages.push({slugs: doc.slugs, hashes});
  }

  // The build serves every default-language page under the other languages too (collectDocsPrerenderPages).
  for (const lang of languages) {
    if (lang === defaultLanguage) continue;
    for (const {slugs, hashes} of defaultPages) {
      if (!urls.has(docsPagePath(lang, slugs))) addPage(urls, {lang, slugs}, hashes);
    }
  }

  urls.set("/", {});
  urls.set("/robots.txt", {});
  urls.set("/sitemap.xml", {});
  for (const lang of languages) {
    urls.set(localizePath(lang, "/llms.txt"), {});
    urls.set(localizePath(lang, "/llms-full.txt"), {});
    urls.set(localeSitemapPath(lang), {});
    // Redirect routes with no content page (valid at runtime).
    urls.set(localizePath(lang, "/"), {});
    urls.set(localizePath(lang, "/api"), {});
    urls.set(`/api/search/${lang}`, {});
  }

  return {
    urls,
    fallbackUrls: [],
  };
}

async function checkLinks(root: string, defaultLanguage: string): Promise<void> {
  const docs = await collectDocs(root);
  const scanned = createScannedPages(docs, defaultLanguage);
  const files: FileObject[] = docs.map((doc) => ({
    path: doc.path,
    content: doc.content,
    url: doc.url,
  }));

  const results = await validateFiles(files, {
    scanned,
    markdown: {
      components: {
        Card: {attributes: ["href"]},
        Link: {attributes: ["href"]},
      },
    },
    checkRelativePaths: "as-url",
  });

  const broken = results.filter((result) => result.errors.length > 0);
  if (broken.length > 0) {
    printErrors(broken, false);
    throw new Error(`Broken internal links found in ${broken.length} file(s).`);
  }
}

// Validates internal doc links at build time (replaces the old standalone
// lint:links script). Build-only: `vp dev` is unaffected, and `vp check`
// stays limited to format/lint/types.
export function linkCheckPlugin({defaultLanguage}: {defaultLanguage: string}): Plugin {
  return {
    name: "rixl-link-check",
    apply: "build",
    async buildStart() {
      await checkLinks(process.cwd(), defaultLanguage);
    },
  };
}
