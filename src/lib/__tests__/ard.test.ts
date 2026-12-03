import {readFileSync} from "node:fs";
import {describe, expect, it} from "vite-plus/test";
import {ARD_MANIFEST_PATH} from "@/lib/ard";

describe("ARD manifest", () => {
  it("is a file in public/ at the advertised path, with entries", () => {
    // The manifest is our own committed JSON; this test is what checks its shape.
    const manifest = JSON.parse(readFileSync(`public${ARD_MANIFEST_PATH}`, "utf8")) as {entries?: object[]};

    expect(manifest.entries?.length).toBeGreaterThan(0);
  });
});
