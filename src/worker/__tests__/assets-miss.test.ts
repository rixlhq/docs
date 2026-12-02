import {describe, expect, it, vi} from "vite-plus/test";
import worker from "../index";

// Requests without an Accept: text/markdown preference, so the Worker only
// passes them through. env.ASSETS.fetch stands in for the assets binding;
// whatever it returns is what the platform would serve under not_found_handling.
function fakeAssets(response = new Response("<html>spa</html>", {status: 200})) {
  return {ASSETS: {fetch: vi.fn(async () => response.clone())}};
}

const missingPage = () => new Response("<html>404</html>", {status: 404});

function request(path: string, init?: RequestInit) {
  return new Request(`https://developers.rixl.com${path}`, init);
}

describe("worker fetch", () => {
  it("returns an uncached 404 for a missing /assets file", async () => {
    const env = fakeAssets(missingPage());
    const response = await worker.fetch(request("/assets/index-abc123.js"), env);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).not.toContain("html");
  });

  it.each(["/assets/index-abc123.js", "/static/index-abc123.js"])("returns an uncached 404 for a missing file under %s", async (path) => {
    const env = fakeAssets(missingPage());
    const response = await worker.fetch(request(path), env);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).not.toContain("html");
  });

  it("returns the same 404 for a navigation request to a missing asset, not the 404 page", async () => {
    const env = fakeAssets(missingPage());
    const response = await worker.fetch(request("/assets/index-abc123.js", {headers: {"sec-fetch-mode": "navigate"}}), env);

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("serves a hashed asset that exists unchanged", async () => {
    const chunk = new Response("console.log(1)", {headers: {"cache-control": "public, max-age=31536000, immutable"}});
    const response = await worker.fetch(request("/static/index-abc123.js"), fakeAssets(chunk));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("console.log(1)");
    expect(response.headers.get("cache-control")).toContain("immutable");
  });

  it("treats a malformed percent-encoding as a miss, not an error", async () => {
    const env = fakeAssets(missingPage());
    const response = await worker.fetch(request("/assets/bad%zz.js"), env);

    expect(response.status).toBe(404);
  });

  it("fails closed with an uncached 502 when the assets binding itself throws", async () => {
    const env = {
      ASSETS: {
        fetch: vi.fn(async () => {
          throw new Error("binding failure");
        }),
      },
    };
    const response = await worker.fetch(request("/en/nope"), env);

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-type")).not.toContain("html");
  });

  it.each(["/en/nope", "/", "/en/sdk", "/assets-backup/x.js", "/api/health"])(
    "delegates %s to the assets binding, which applies not_found_handling",
    async (path) => {
      const env = fakeAssets();
      const response = await worker.fetch(request(path), env);

      expect(env.ASSETS.fetch).toHaveBeenCalledOnce();
      expect(await response.text()).toBe("<html>spa</html>");
    }
  );
});
