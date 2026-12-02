import {isMarkdownPreferred} from "fumadocs-core/negotiation";

type Assets = {fetch(request: Request): Promise<Response>};

const FILE_EXTENSION = /\.[a-z0-9]+$/iu;

/** A page URL (no file extension) is the only kind with an HTML and a Markdown form. */
export function isNegotiable(request: Request): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  return !FILE_EXTENSION.test(new URL(request.url).pathname);
}

export function varyOnAccept(response: Response): Response {
  const varied = new Response(response.body, response);
  varied.headers.append("vary", "Accept");
  return varied;
}

/**
 * Serves the prerendered .md twin of a page to a client that prefers
 * text/markdown (Claude Code, Cursor). Undefined when it doesn't, or when the
 * page has no twin, so the caller serves the HTML as usual.
 */
export async function fetchMarkdownTwin(request: Request, assets: Assets): Promise<Response | undefined> {
  if (!isNegotiable(request) || !isMarkdownPreferred(request)) return undefined;
  const url = new URL(request.url);
  url.pathname = `${url.pathname.replace(/\/$/u, "")}.md`;
  const twin = await assets.fetch(new Request(url, request));
  if (!twin.ok) return undefined;
  const markdown = varyOnAccept(twin);
  markdown.headers.set("content-type", "text/markdown; charset=utf-8");
  return markdown;
}
