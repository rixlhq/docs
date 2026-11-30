/**
 * Runs only when no static asset matched the request (run_worker_first stays
 * unset, so asset hits never reach this Worker).
 *
 * A missing hashed-asset file (/static/*, or legacy /assets/*) gets a real,
 * uncached 404 instead of the not-found page. _headers marks these paths
 * immutable, so a browser that asked for a chunk the serving version lacks
 * (a rollout's mixed-version moment) could keep that page for a year and fail
 * on every later load. A 404 with no-store
 * is never cached: the page's own recovery reloads, and the retry reaches a
 * consistent build. That needs version affinity: a zone Transform Rule setting
 * the Cloudflare-Workers-Version-Key request header to ip.src on every custom
 * domain. Without it each request is routed on its own, so a reload can land
 * on mixed builds again (workers.dev cannot have the rule).
 *
 * The assets_navigation_has_no_effect flag makes navigation misses reach this
 * Worker too — otherwise a typed hashed-asset URL would still get the
 * not-found page. Every non-asset miss delegates to the binding, which keeps
 * the configured not_found_handling (the 404 page for an unknown page like
 * /en/nope).
 */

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
    // Both hashed-asset prefixes: /static/ since the URL-prefix change, and the
    // legacy /assets/ — dropping it would let stale-HTML requests re-poison it.
    if (pathname.startsWith("/assets/") || pathname.startsWith("/static/")) return noStore(404, "Not found");
    try {
      return await env.ASSETS.fetch(request);
    } catch (error) {
      // A caught-and-returned 502 is invisible to Workers observability,
      // which only traces uncaught exceptions — log it ourselves.
      console.error("ASSETS binding fetch failed", error);
      return noStore(502, "Service unavailable");
    }
  },
};
