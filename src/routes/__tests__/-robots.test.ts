import {describe, expect, it} from "vite-plus/test";
import {Route} from "../robots[.]txt";

async function getRobotsText(): Promise<string> {
  // TanStack types the handlers generically; the route defines a plain GET.
  const handlers = Route.options.server?.handlers as {GET: () => Promise<Response>} | undefined;
  if (!handlers) throw new Error("robots.txt route has no GET handler");
  return (await handlers.GET()).text();
}

describe("robots.txt", () => {
  it("allows crawling and advertises the sitemap", async () => {
    const text = await getRobotsText();

    expect(text).toContain("User-agent: *");
    expect(text).toMatch(/^Sitemap: https:\/\/developers\.rixl\.com\/sitemap\.xml$/mu);
  });

  it("points agents to the ARD manifest", async () => {
    const text = await getRobotsText();

    expect(text).toMatch(/^Agentmap: https:\/\/developers\.rixl\.com\/\.well-known\/ard\.json$/mu);
  });
});
