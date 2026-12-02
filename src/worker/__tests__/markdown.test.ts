import {describe, expect, it, vi} from "vite-plus/test";
import worker from "../index";

const markdownAccept = {accept: "text/markdown, text/html;q=0.9"};

function assets(files: Record<string, string>) {
  return {
    ASSETS: {
      fetch: vi.fn(async (request: Request) => {
        const body = files[new URL(request.url).pathname];
        return body === undefined
          ? new Response("<html>404</html>", {status: 404, headers: {"content-type": "text/html"}})
          : new Response(body, {headers: {"content-type": "text/html"}});
      }),
    },
  };
}

function request(path: string, headers?: HeadersInit, method = "GET") {
  return new Request(`https://developers.rixl.com${path}`, {headers, method});
}

describe("worker content negotiation", () => {
  it("serves a page's .md twin to a client that prefers text/markdown", async () => {
    const env = assets({"/en/home.md": "# Home", "/en/home": "<html>home</html>"});
    const response = await worker.fetch(request("/en/home", markdownAccept), env);

    expect(response.status).toBe(200);
    expect(await response.text()).toBe("# Home");
    expect(response.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(response.headers.get("vary")).toContain("Accept");
  });

  it("ignores a trailing slash when looking up the twin", async () => {
    const env = assets({"/en/home.md": "# Home"});
    const response = await worker.fetch(request("/en/home/", markdownAccept), env);

    expect(await response.text()).toBe("# Home");
  });

  it("serves HTML to a browser, marked as varying by Accept", async () => {
    const env = assets({"/en/home.md": "# Home", "/en/home": "<html>home</html>"});
    const response = await worker.fetch(request("/en/home", {accept: "text/html,application/xhtml+xml,*/*;q=0.8"}), env);

    expect(await response.text()).toBe("<html>home</html>");
    expect(response.headers.get("vary")).toContain("Accept");
  });

  it("falls back to the page when there is no twin", async () => {
    const env = assets({"/en/api": "<html>api</html>"});
    const response = await worker.fetch(request("/en/api", markdownAccept), env);

    expect(await response.text()).toBe("<html>api</html>");
  });

  it("leaves files with an extension alone", async () => {
    const env = assets({"/llms.txt": "# Rixl"});
    const response = await worker.fetch(request("/llms.txt", markdownAccept), env);

    expect(await response.text()).toBe("# Rixl");
    expect(env.ASSETS.fetch).toHaveBeenCalledOnce();
    expect(response.headers.get("vary")).toBeNull();
  });

  it("does not negotiate other methods", async () => {
    const env = assets({"/en/home.md": "# Home"});
    await worker.fetch(request("/en/home", markdownAccept, "POST"), env);

    expect(env.ASSETS.fetch).toHaveBeenCalledOnce();
    expect(new URL((env.ASSETS.fetch.mock.calls[0]?.[0] as Request).url).pathname).toBe("/en/home");
  });
});
