import "@tanstack/react-start/server-only";
import {getBaseUrl} from "@/lib/base-url";
import {renderLlmsIndex} from "@/lib/llms-index";
import {getPageMeta, type ApiOperation} from "@/lib/page-meta";

type LLMPageData = {
  title?: string;
  description?: string;
  getText?: unknown;
  getOpenAPIPageProps?: () => {operations?: ApiOperation[]};
  getSchema?: unknown;
};

function hasLLMText(data: LLMPageData) {
  const hasMarkdownText = typeof data.getText === "function";
  const hasOpenApiData = typeof data.getOpenAPIPageProps === "function" && typeof data.getSchema === "function";
  return hasMarkdownText || hasOpenApiData;
}

async function getLLMPages(lang: string) {
  const {source} = await import("@/lib/source.server");
  return source.getPages(lang).filter((page) => hasLLMText(page.data as LLMPageData));
}

function textResponse(body: string) {
  return new Response(body, {headers: {"Content-Type": "text/plain; charset=utf-8"}});
}

export async function createLlmsIndexResponse(lang: string) {
  const pages = await getLLMPages(lang);
  const body = renderLlmsIndex({
    lang,
    baseUrl: getBaseUrl(),
    pages: pages.map((page) => {
      const data = page.data as LLMPageData;
      const operation = data.getOpenAPIPageProps?.().operations?.[0];
      const meta = getPageMeta({
        slugs: page.slugs,
        title: data.title,
        description: data.description,
        operation: operation && {method: operation.method, path: operation.path},
      });
      return {url: page.url, slugs: page.slugs, title: meta.socialTitle, description: meta.description};
    }),
  });
  return textResponse(body);
}

export async function createLlmsFullResponse(lang: string) {
  const [{getLLMText}, pages] = await Promise.all([import("@/lib/get-llm-text/index.server"), getLLMPages(lang)]);
  const texts = await Promise.all(pages.map((page) => getLLMText(page as Parameters<typeof getLLMText>[0])));
  return textResponse(texts.join("\n\n"));
}
