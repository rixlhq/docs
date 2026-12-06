/**
 * Runs first for page URLs (run_worker_first in wrangler.jsonc), so it can
 * answer content negotiation: a client that prefers text/markdown gets the
 * page's prerendered .md twin. Every other request is handed to the assets
 * binding, which keeps the configured not_found_handling (the 404 page for an
 * unknown page like /nope).
 *
 * Hashed files (/static/*, legacy /assets/*) never reach it. A missing one
 * gets the 404 page, which the rixl.com zone Transform Rule "Hashed asset
 * misses are never cached" marks no-store, so _headers' immutable never
 * sticks to it.
 */

import {fetchMarkdownTwin, isNegotiable, varyOnAccept} from "./markdown";

export type Env = {
  ASSETS: {fetch(request: Request): Promise<Response>};
};

const unavailable = () =>
  new Response("Service unavailable", {
    status: 502,
    headers: {"cache-control": "no-store", "content-type": "text/plain; charset=utf-8"},
  });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const markdown = await fetchMarkdownTwin(request, env.ASSETS);
      if (markdown) return markdown;
      const response = await env.ASSETS.fetch(request);
      return isNegotiable(request) ? varyOnAccept(response) : response;
    } catch (error) {
      // A caught-and-returned 502 is invisible to Workers observability,
      // which only traces uncaught exceptions — log it ourselves.
      console.error("ASSETS binding fetch failed", error);
      return unavailable();
    }
  },
};
