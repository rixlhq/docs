import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {describe, expect, it} from "vite-plus/test";

type Entry = {identifier: string; type: string; url?: string; data?: {name: string; remotes: Array<{type: string; url: string}>}};

function read(name: string) {
  return JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../public/.well-known", name), "utf8")) as {
    specVersion?: string;
    entries: Entry[];
  };
}

const ard = read("ard.json");
const catalog = read("ai-catalog.json");

describe("agent discovery files", () => {
  it("lists the same entries in the ARD manifest and the AI Catalog", () => {
    expect(catalog.entries).toEqual(ard.entries);
    expect(catalog.specVersion).toBe("1.0");
  });

  it("points the OpenAPI entry at the copy this site serves", () => {
    const entry = ard.entries.find((e) => e.type === "application/vnd.oai.openapi");
    expect(entry?.url).toBe("https://developers.rixl.com/openapi.yaml");
  });

  it("embeds the MCP server card for the public Streamable HTTP endpoint", () => {
    const entry = ard.entries.find((e) => e.type === "application/mcp-server-card+json");
    expect(entry?.url).toBeUndefined();
    expect(entry?.data?.name).toBe("com.rixl/mcp");
    expect(entry?.data?.remotes).toContainEqual(expect.objectContaining({type: "streamable-http", url: "https://api.rixl.com/mcp"}));
  });

  it("gives every entry exactly one of url or data", () => {
    for (const entry of ard.entries) expect(Number(entry.url !== undefined) + Number(entry.data !== undefined)).toBe(1);
  });
});
