// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from "vite-plus/test";
import {RELOAD_COOLDOWN_MS, reloadOnMissingModule, startChunkRecovery} from "../chunk-recovery";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

// What Vite reports for a stylesheet a lazy import needed but could not load.
const CSS_PRELOAD_FAILURE = new Error("Unable to preload CSS for /assets/route-abc.css");

function preloadError(payload: Error = CSS_PRELOAD_FAILURE): Event {
  return Object.assign(new Event("vite:preloadError", {cancelable: true}), {payload});
}

/** Makes the window.sessionStorage getter throw, as browsers do when site storage is blocked, for the length of `run`. */
async function withBlockedSessionStorage(run: () => void | Promise<void>): Promise<void> {
  const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    get() {
      throw new DOMException("denied", "SecurityError");
    },
  });
  try {
    await run();
  } finally {
    Object.defineProperty(window, "sessionStorage", descriptor);
  }
}

// The spec's reload budget window, stated here so a change to it fails a test.
const BUDGET_WINDOW_MS = 10 * 60_000;

describe("blocked session storage", () => {
  afterEach(() => {
    delete window.__appBooted;
  });

  it("still arms and marks the app booted, so the boot handler stands down", async () => {
    const reload = vi.fn();
    let stop: () => void = () => undefined;
    await withBlockedSessionStorage(() => {
      expect(() => (stop = startChunkRecovery({reload, now: () => 1_000}))).not.toThrow();
      expect(window.__appBooted).toBe(true);

      // No way to remember the reload, so a loop could not be stopped: do not reload.
      window.dispatchEvent(preloadError());
    });
    stop();

    expect(reload).not.toHaveBeenCalled();
  });

  it("a lazy import that fails rejects with its own error, not the storage error", async () => {
    const missing = new TypeError("Failed to fetch dynamically imported module: https://developers.rixl.com/static/a.js");
    const reload = vi.fn();
    const load = reloadOnMissingModule(() => Promise.reject(missing), {reload, now: () => 1_000});

    await withBlockedSessionStorage(async () => {
      await expect(load()).rejects.toBe(missing);
    });
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("startChunkRecovery", () => {
  let stop: () => void = () => undefined;
  afterEach(() => {
    stop();
    delete window.__chunkReloadPending;
  });

  it("reloads when a chunk fails to load", () => {
    const reload = vi.fn();
    stop = startChunkRecovery({reload, storage: memoryStorage(), now: () => 1_000});

    window.dispatchEvent(preloadError());

    expect(reload).toHaveBeenCalledOnce();
  });

  it.each([
    "Failed to fetch dynamically imported module: https://developers.rixl.com/static/route-abc.js",
    "error loading dynamically imported module: https://developers.rixl.com/static/route-abc.js",
    "Importing a module script failed.",
  ])("reloads for a failed module import too, since not every importer has its own recovery (%s)", (message) => {
    const reload = vi.fn();
    stop = startChunkRecovery({reload, storage: memoryStorage(), now: () => 1_000});

    window.dispatchEvent(preloadError(new Error(message)));

    expect(reload).toHaveBeenCalledOnce();
  });

  it("lets the failed import reject, since a prevented one resolves to undefined and crashes its caller", () => {
    stop = startChunkRecovery({reload: vi.fn(), storage: memoryStorage(), now: () => 1_000});
    const event = preloadError();

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
  });

  it("does not reload again within the cooldown, so a chunk missing everywhere cannot loop", () => {
    const reload = vi.fn();
    const storage = memoryStorage();
    let now = 1_000;
    stop = startChunkRecovery({reload, storage, now: () => now});

    window.dispatchEvent(preloadError());
    now += RELOAD_COOLDOWN_MS - 1;
    const second = preloadError();
    window.dispatchEvent(second);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("allows at most two reloads per 10 minutes when a chunk fails on every page load", () => {
    const reload = vi.fn();
    const storage = memoryStorage();
    let now = 1_000;

    for (let load = 0; load < 5; load++) {
      stop();
      delete window.__chunkReloadPending;
      stop = startChunkRecovery({reload, storage, now: () => now});
      window.dispatchEvent(preloadError());
      now += RELOAD_COOLDOWN_MS + 5_000;
    }

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["blocks a third reload until 10 minutes after the last one", -1, 2],
    ["reloads again once 10 minutes have passed since the last reload", 1, 3],
  ])("%s", (_title, offsetMs, expectedReloads) => {
    const reload = vi.fn();
    const storage = memoryStorage();
    const failureTimes = [1_000, 1_000 + RELOAD_COOLDOWN_MS + 5_000];
    failureTimes.push(failureTimes[1]! + BUDGET_WINDOW_MS + offsetMs);

    for (const at of failureTimes) {
      stop();
      delete window.__chunkReloadPending;
      stop = startChunkRecovery({reload, storage, now: () => at});
      window.dispatchEvent(preloadError());
    }

    expect(reload).toHaveBeenCalledTimes(expectedReloads);
  });

  it("reloads again once the cooldown has passed", () => {
    const reload = vi.fn();
    let now = 1_000;
    stop = startChunkRecovery({reload, storage: memoryStorage(), now: () => now});

    window.dispatchEvent(preloadError());
    now += RELOAD_COOLDOWN_MS;
    window.dispatchEvent(preloadError());

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("remembers the last reload across page loads through session storage", () => {
    const storage = memoryStorage();
    const first = startChunkRecovery({reload: vi.fn(), storage, now: () => 1_000});
    window.dispatchEvent(preloadError());
    first();

    const reload = vi.fn();
    stop = startChunkRecovery({reload, storage, now: () => 2_000});
    window.dispatchEvent(preloadError());

    expect(reload).not.toHaveBeenCalled();
  });

  it("leaves the error alone when session storage is unavailable, since a loop could not be stopped", () => {
    const reload = vi.fn();
    const storage = memoryStorage();
    storage.getItem = () => {
      throw new DOMException("denied", "SecurityError");
    };
    stop = startChunkRecovery({reload, storage, now: () => 1_000});

    window.dispatchEvent(preloadError());

    expect(reload).not.toHaveBeenCalled();
  });

  it("stops listening when unsubscribed", () => {
    const reload = vi.fn();
    startChunkRecovery({reload, storage: memoryStorage(), now: () => 1_000})();

    window.dispatchEvent(preloadError());

    expect(reload).not.toHaveBeenCalled();
  });

  it("clears the boot retry sequence when the app boots, so a later failure gets a fresh budget", () => {
    window.sessionStorage.setItem("boot-recovery:reload-count", "2");
    window.sessionStorage.setItem("boot-recovery:last-reload", "1000");
    stop = startChunkRecovery({reload: vi.fn(), storage: memoryStorage(), now: () => 2_000});

    expect(window.sessionStorage.getItem("boot-recovery:reload-count")).toBeNull();
    expect(window.sessionStorage.getItem("boot-recovery:last-reload")).toBeNull();
  });

  it("marks the app as booted once its own recovery is armed, so the inline boot listener stands down", () => {
    delete window.__appBooted;

    stop = startChunkRecovery({reload: vi.fn(), storage: memoryStorage(), now: () => 1_000});

    expect(window.__appBooted).toBe(true);
  });
});

describe("reloadOnMissingModule", () => {
  let stop: () => void = () => undefined;
  afterEach(() => {
    stop();
    delete window.__chunkReloadPending;
  });
  const MISSING_MODULE = new Error("Failed to fetch dynamically imported module: https://developers.rixl.com/static/qr-abc.js");

  it("resolves with the module when the import succeeds", async () => {
    const reload = vi.fn();
    const importer = reloadOnMissingModule(() => Promise.resolve({default: "module"}), {reload, storage: memoryStorage()});

    await expect(importer()).resolves.toEqual({default: "module"});
    expect(reload).not.toHaveBeenCalled();
  });

  it("reloads instead of rejecting when the module is missing", async () => {
    const reload = vi.fn();
    const importer = reloadOnMissingModule(() => Promise.reject(MISSING_MODULE), {reload, storage: memoryStorage(), now: () => 1_000});

    void importer();
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it("waits for a reload already under way instead of rejecting into an error screen", async () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    stop = startChunkRecovery({reload, storage, now: () => 1_000});
    // Vite reports the failed import before the importer's own catch runs.
    window.dispatchEvent(preloadError(MISSING_MODULE));

    const settled = vi.fn();
    void reloadOnMissingModule(() => Promise.reject(MISSING_MODULE), {reload, storage, now: () => 1_000})().then(settled, settled);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(reload).toHaveBeenCalledOnce();
    expect(settled).not.toHaveBeenCalled();
  });

  it("rejects within the cooldown, so a module missing everywhere cannot loop", async () => {
    const storage = memoryStorage();
    const options = {reload: vi.fn(), storage, now: () => 1_000};
    void reloadOnMissingModule(() => Promise.reject(MISSING_MODULE), options)();
    await vi.waitFor(() => expect(options.reload).toHaveBeenCalledOnce());
    // The reload replaced the page; the next one starts with nothing pending.
    delete window.__chunkReloadPending;

    await expect(reloadOnMissingModule(() => Promise.reject(MISSING_MODULE), options)()).rejects.toBe(MISSING_MODULE);
  });

  it("rejects any other failure without reloading", async () => {
    const reload = vi.fn();
    const failure = new Error("boom");

    await expect(reloadOnMissingModule(() => Promise.reject(failure), {reload, storage: memoryStorage()})()).rejects.toBe(failure);
    expect(reload).not.toHaveBeenCalled();
  });
});
