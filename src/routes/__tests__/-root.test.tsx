// @vitest-environment jsdom
import {act, type ReactNode} from "react";
import {createRoot} from "react-dom/client";
import {beforeEach, describe, expect, it, vi} from "vite-plus/test";
import {BOOT_RECOVERY_SCRIPT} from "@/lib/boot-recovery";

const startChunkRecovery = vi.fn();
vi.mock("@/lib/chunk-recovery", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/chunk-recovery")>()),
  startChunkRecovery: () => startChunkRecovery(),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useParams: () => ({}),
  HeadContent: () => null,
  Scripts: () => null,
}));
// The document's providers are not what these tests are about.
vi.mock("fumadocs-core/framework/tanstack", () => ({TanstackProvider: ({children}: {children: ReactNode}) => children}));
vi.mock("@/components/layout/shared/provider.tsx", () => ({Provider: ({children}: {children: ReactNode}) => children}));
vi.mock("@/components/layout/shared/layout-client.tsx", () => ({Body: ({children}: {children: ReactNode}) => children}));

type RootOptions = {
  head: () => {scripts: {children?: string}[]; links: {rel: string; href?: string}[]};
  shellComponent: (props: {children: ReactNode}) => ReactNode;
};

async function freshRoot(): Promise<RootOptions> {
  // The once-flag lives at module level, so each test loads its own copy.
  vi.resetModules();
  const {Route} = await import("../__root");
  // The route's options object is typed by TanStack's generics; only these two members are used.
  return Route.options as unknown as RootOptions;
}

// Each test imports the module graph afresh; on a cold CI runner that alone
// can pass the default 5 s.
const COLD_IMPORT_TIMEOUT_MS = 30_000;

describe("root route", {timeout: COLD_IMPORT_TIMEOUT_MS}, () => {
  beforeEach(() => startChunkRecovery.mockClear());

  it("puts the boot-recovery script first, before any startup script can fail", async () => {
    const {head} = await freshRoot();

    expect(head().scripts[0]?.children).toBe(BOOT_RECOVERY_SCRIPT);
  });

  it("arms chunk recovery once, however often the document mounts", async () => {
    const {shellComponent: RootDocument} = await freshRoot();
    // Rendering <html> inside the test's <div> warns; the warning is not under test.
    const silence = vi.spyOn(console, "error").mockImplementation(() => undefined);

    for (let mount = 0; mount < 2; mount += 1) {
      const root = createRoot(document.createElement("div"));
      await act(async () => root.render(<RootDocument>page</RootDocument>));
      await act(async () => root.unmount());
    }
    silence.mockRestore();

    expect(startChunkRecovery).toHaveBeenCalledOnce();
  });

  it("links every page to the ARD manifest", async () => {
    const {head} = await freshRoot();

    expect(head().links).toContainEqual({rel: "ard", href: "https://developers.rixl.com/.well-known/ard.json"});
  });

  it("links the browser and touch icon set", async () => {
    const {head} = await freshRoot();

    expect(head().links).toEqual(
      expect.arrayContaining([
        {rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "any"},
        {rel: "icon", type: "image/svg+xml", href: "/favicon.svg"},
        {rel: "icon", type: "image/png", href: "/favicon-32x32.png", sizes: "32x32"},
        {rel: "icon", type: "image/png", href: "/favicon-16x16.png", sizes: "16x16"},
        {rel: "icon", type: "image/png", href: "/favicon-48x48.png", sizes: "48x48"},
        {rel: "icon", type: "image/png", href: "/icon.png", sizes: "512x512"},
        {rel: "apple-touch-icon", href: "/apple-touch-icon.png", sizes: "180x180"},
        {rel: "mask-icon", href: "/mask-icon.svg", color: "#000000"},
        {rel: "manifest", href: "/manifest.json"},
      ])
    );
  });
});
