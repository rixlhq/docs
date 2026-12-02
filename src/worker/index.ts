/**
 * Runs first for every request (run_worker_first in wrangler.jsonc), so it
 * can answer content negotiation: a client that prefers text/markdown gets
 * the page's prerendered .md twin. Every other request is handed to the
 * assets binding.
 *
 * A missing hashed-asset file (/static/*, or legacy /assets/*) gets a real,
 * uncached 404 instead of the not-found page. _headers marks these paths
 * immutable, so a browser that asked for a chunk the serving version lacks
 * (a rollout's mixed-version moment) could keep that page for a year and fail
 * on every later load. A 404 with no-store is never cached: the page's own
 * recovery reloads, and the retry reaches a consistent build. That needs
 * version affinity: a zone Transform Rule setting the
 * Cloudflare-Workers-Version-Key request header to ip.src on every custom
 * domain. Without it each request is routed on its own, so a reload can land
 * on mixed builds again (workers.dev cannot have the rule).
 *
 * Everything else the binding answers keeps the configured
 * not_found_handling (the 404 page for an unknown page like /en/nope).
 */

import {fetchMarkdownTwin, isNegotiable, varyOnAccept} from "./markdown";

export type Env = {
  ASSETS: {fetch(request: Request): Promise<Response>};
};

const noStore = (status: number, body: string) =>
  new Response(body, {
    status,
    headers: {"cache-control": "no-store", "content-type": "text/plain; charset=utf-8"},
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const {pathname} = new URL(request.url);
    try {
      // Both hashed-asset prefixes: /static/ since the URL-prefix change, and the
      // legacy /assets/ — dropping it would let stale-HTML requests re-poison it.
      if (pathname.startsWith("/assets/") || pathname.startsWith("/static/")) {
        const asset = await env.ASSETS.fetch(request);
        return asset.status === 404 ? noStore(404, "Not found") : asset;
      }
      const markdown = await fetchMarkdownTwin(request, env.ASSETS);
      if (markdown) return markdown;
      const response = await env.ASSETS.fetch(request);
      return isNegotiable(request) ? varyOnAccept(response) : response;
    } catch (error) {
      // A caught-and-returned 502 is invisible to Workers observability,
      // which only traces uncaught exceptions — log it ourselves.
      console.error("ASSETS binding fetch failed", error);
      return noStore(502, "Service unavailable");
    }
  },
};
