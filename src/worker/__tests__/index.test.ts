import {describe, expect, it, vi} from "vite-plus/test";
import worker from "../index";

// Requests without an Accept: text/markdown preference, so the Worker only
// passes them through. env.ASSETS.fetch stands in for the assets binding;
// whatever it returns is what the platform would serve under not_found_handling.
function fakeAssets(response = new Response("<html>spa</html>", {status: 200})) {
  return {ASSETS: {fetch: vi.fn(async () => response.clone())}};
}

function request(path: string, init?: RequestInit) {
  return new Request(`https://developers.rixl.com${path}`, init);
}

describe("worker fetch", () => {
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

  it.each(["/en/nope", "/", "/en/sdk", "/api/health"])(
    "delegates %s to the assets binding, which applies not_found_handling",
    async (path) => {
      const env = fakeAssets();
      const response = await worker.fetch(request(path), env);

      expect(env.ASSETS.fetch).toHaveBeenCalledOnce();
      expect(await response.text()).toBe("<html>spa</html>");
    }
  );
});
