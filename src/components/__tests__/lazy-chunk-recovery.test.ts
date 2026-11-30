import {beforeEach, describe, expect, it, vi} from "vite-plus/test";

// Every importer handed to reloadOnMissingModule, so the test can call it.
const recovered: (() => Promise<{default: unknown}>)[] = [];
vi.mock("@/lib/chunk-recovery", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chunk-recovery")>()),
  reloadOnMissingModule: (importer: () => Promise<{default: unknown}>) => {
    recovered.push(importer);
    return importer;
  },
}));
vi.mock("@/components/search", () => ({default: "search dialog"}));
vi.mock("@rixl/media-react/video", () => ({Video: "rixl video"}));

async function recoveredDefaults(): Promise<unknown[]> {
  return Promise.all(recovered.map(async (importer) => (await importer()).default));
}

// A tab left open across a rollout asks for chunks the new version no longer
// has; each lazy component must reload then, not fall into an error boundary.
// Each test imports the module graph afresh; on a cold CI runner that alone
// can pass the default 5 s.
const COLD_IMPORT_TIMEOUT_MS = 30_000;

describe("lazy components load through chunk recovery", {timeout: COLD_IMPORT_TIMEOUT_MS}, () => {
  beforeEach(() => {
    vi.resetModules();
    recovered.length = 0;
  });

  it("the search dialog", async () => {
    await import("../layout/shared/provider.tsx");

    expect(await recoveredDefaults()).toEqual(["search dialog"]);
  });

  it("the video player", async () => {
    await import("../mdx/video.tsx");

    expect(await recoveredDefaults()).toEqual(["rixl video"]);
  });
});
