// @vitest-environment jsdom
import {runInNewContext} from "node:vm";
import {afterEach, describe, expect, it, vi} from "vite-plus/test";
import {BOOT_RECOVERY_SCRIPT, buildBootRecoveryScript, installBootRecovery, reportBootFailure} from "../boot-recovery";
import {RELOAD_COOLDOWN_MS} from "../chunk-recovery";

interface StrykerNamespace {
  activeMutant?: string;
  hitCount?: number;
  hitLimit?: number;
  currentTestId?: string;
  mutantCoverage?: {static: Record<string, number>; perTest: Record<string, Record<string, number>>};
}

// Stryker's instrumentation helpers, which serialization strips from the vm context.
function strykerVmShims() {
  const ns = (globalThis as {__stryker__?: StrykerNamespace}).__stryker__;
  if (!ns) return {};
  return {
    stryMutAct_9fa48: (id: string) => {
      if (ns.activeMutant !== id) return false;
      // hitLimit is set only alongside hitCount; undefined means no limit, as in Stryker's helper.
      if (ns.hitCount !== undefined && ++ns.hitCount > (ns.hitLimit ?? Number.POSITIVE_INFINITY)) {
        throw new Error(`Stryker: Hit count limit reached (${ns.hitCount})`);
      }
      return true;
    },
    stryCov_9fa48: (...ids: string[]) => {
      const coverage = (ns.mutantCoverage ??= {static: {}, perTest: {}});
      const hits = ns.currentTestId ? (coverage.perTest[ns.currentTestId] ??= {}) : coverage.static;
      for (const id of ids) hits[id] = (hits[id] ?? 0) + 1;
    },
  };
}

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

type CapturedCall = {type: string; listener: EventListener; capture?: boolean};

// The listener's event target is an element, which a plain Event cannot carry;
// fake the dispatch and hand the listener the object it reads.
function fakeTarget() {
  const calls: CapturedCall[] = [];
  return {
    calls,
    addEventListener(type: string, listener: EventListener, capture?: boolean) {
      calls.push({type, listener, capture});
    },
    removeEventListener(_type: string, listener: EventListener) {
      const index = calls.findIndex((c) => c.listener === listener);
      if (index !== -1) calls.splice(index, 1);
    },
    fire(el: Element) {
      calls.find((c) => c.type === "error")?.listener({target: el} as unknown as Event);
    },
  };
}

function failingScript(src = "/assets/missing.js"): HTMLScriptElement {
  const el = document.createElement("script");
  el.src = src;
  return el;
}

function fakeScheduler() {
  const timers: {callback: () => void; delay: number}[] = [];
  return {
    timers,
    schedule(callback: () => void, delay: number) {
      timers.push({callback, delay});
    },
  };
}

describe("installBootRecovery", () => {
  let stop: () => void = () => undefined;
  afterEach(() => {
    stop();
    delete window.__appBooted;
  });

  it("listens for error events in the capture phase, before the app runs", () => {
    const target = fakeTarget();
    stop = installBootRecovery({target, reload: vi.fn(), storage: memoryStorage()});

    expect(target.calls).toContainEqual({type: "error", listener: expect.any(Function), capture: true});
  });

  it.each(["/assets/missing.js", "/static/missing.js"])("reloads when a startup script under %s fails to load", (src) => {
    const target = fakeTarget();
    const reload = vi.fn();
    stop = installBootRecovery({target, reload, storage: memoryStorage()});

    target.fire(failingScript(src));

    expect(reload).toHaveBeenCalledOnce();
  });

  it("ignores a modulepreload miss, which loses only a fetch hint — a real chunk failure surfaces on the importing script", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    stop = installBootRecovery({target, reload, storage: memoryStorage(), showStuck: vi.fn()});
    const link = document.createElement("link");
    link.rel = "modulepreload";
    link.href = "/assets/chunk-abc.js";

    target.fire(link);

    expect(reload).not.toHaveBeenCalled();
  });

  it.each<[string, Element]>([
    ["an image", Object.assign(document.createElement("img"), {src: "/assets/logo.js"})],
    ["a script outside /assets", Object.assign(document.createElement("script"), {src: "/other/app.js"})],
    ["a stylesheet link", Object.assign(document.createElement("link"), {href: "/assets/index-abc.css"})],
    ["another origin's script", Object.assign(document.createElement("script"), {src: "https://cdn.example.com/assets/x.js"})],
    [
      "a same-length foreign origin's script",
      Object.assign(document.createElement("script"), {
        // One char swapped after "://" — identical length, different origin.
        src: `${location.origin.slice(0, 7)}x${location.origin.slice(8)}/assets/x.js`,
      }),
    ],
  ])("ignores a failure on %s, which cannot break the module graph", (_name, el) => {
    const target = fakeTarget();
    const reload = vi.fn();
    stop = installBootRecovery({target, reload, storage: memoryStorage(), showStuck: vi.fn()});

    target.fire(el);

    expect(reload).not.toHaveBeenCalled();
  });

  it("ignores a second failure in the same page while the first reload is pending", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    const report = vi.fn();
    stop = installBootRecovery({target, reload, report, storage: memoryStorage(), now: () => 1_000});

    target.fire(failingScript("/static/a.js"));
    target.fire(failingScript("/static/b.js"));

    expect(reload).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
  });

  it("schedules the next reload at cooldown expiry instead of reporting transient skew", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    const report = vi.fn();
    const showStuck = vi.fn();
    const scheduler = fakeScheduler();
    const storage = memoryStorage();
    let now = 1_000;
    stop = installBootRecovery({target, reload, report, storage, now: () => now, showStuck, schedule: scheduler.schedule});
    target.fire(failingScript());
    stop();

    // The reloaded page fails again inside the cooldown: wait out the skew, then retry.
    const second = fakeTarget();
    now = 2_000;
    stop = installBootRecovery({target: second, reload, report, storage, now: () => now, showStuck, schedule: scheduler.schedule});
    second.fire(failingScript());

    expect(reload).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
    expect(showStuck).not.toHaveBeenCalled();
    expect(scheduler.timers).toEqual([{callback: expect.any(Function), delay: RELOAD_COOLDOWN_MS - 1_000}]);

    now = 11_000;
    scheduler.timers[0]!.callback();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("remembers the attempt count across page loads, so a persistent failure stops retrying and reports", () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    const report = vi.fn();
    const showStuck = vi.fn();
    const scheduler = fakeScheduler();
    const options = {reload, report, showStuck, storage, schedule: scheduler.schedule};
    const first = fakeTarget();
    const firstStop = installBootRecovery({...options, target: first, now: () => 1_000});
    first.fire(failingScript());
    firstStop();

    const second = fakeTarget();
    const secondStop = installBootRecovery({...options, target: second, now: () => 2_000});
    second.fire(failingScript());
    scheduler.timers[0]!.callback();
    secondStop();

    const third = fakeTarget();
    stop = installBootRecovery({...options, target: third, now: () => 12_000});
    third.fire(failingScript());

    expect(reload).toHaveBeenCalledTimes(2);
    expect(report).toHaveBeenCalledOnce();
    expect(showStuck).toHaveBeenCalledOnce();
  });

  it("shows the stuck message when the sessionStorage getter itself throws, without killing the listener", () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, "sessionStorage")!;
    Object.defineProperty(window, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
    const target = fakeTarget();
    const reload = vi.fn();
    const showStuck = vi.fn();
    const report = vi.fn();
    stop = installBootRecovery({target, reload, showStuck, report});

    target.fire(failingScript());
    Object.defineProperty(window, "sessionStorage", descriptor);

    expect(reload).not.toHaveBeenCalled();
    expect(showStuck).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
  });

  it("shows the stuck message without reloading when session storage is unavailable, since a loop could not be stopped", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    const showStuck = vi.fn();
    const storage = memoryStorage();
    storage.getItem = () => {
      throw new DOMException("denied", "SecurityError");
    };
    const report = vi.fn();
    stop = installBootRecovery({target, reload, storage, now: () => 1_000, showStuck, report});

    target.fire(failingScript());

    expect(reload).not.toHaveBeenCalled();
    expect(showStuck).toHaveBeenCalledOnce();
    expect(report).not.toHaveBeenCalled();
  });

  it("shows the stuck message without reporting when the reload itself throws before the retry budget is exhausted", () => {
    const target = fakeTarget();
    const report = vi.fn();
    const showStuck = vi.fn();
    const reload = vi.fn(() => {
      throw new Error("reload blocked");
    });
    stop = installBootRecovery({target, reload, report, showStuck, storage: memoryStorage()});

    target.fire(failingScript());

    expect(report).not.toHaveBeenCalled();
    expect(showStuck).toHaveBeenCalledOnce();
  });

  it("ignores failures once the app is booted, leaving them to chunk recovery", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    window.__appBooted = true;
    stop = installBootRecovery({target, reload, storage: memoryStorage()});

    target.fire(failingScript());

    expect(reload).not.toHaveBeenCalled();
  });

  it("installs the listeners only once per page, since hydration re-executes the script", () => {
    const target = fakeTarget();
    installBootRecovery({target, reload: vi.fn(), storage: memoryStorage()});
    stop = installBootRecovery({target, reload: vi.fn(), storage: memoryStorage()});

    expect(target.calls.map((call) => call.type)).toEqual(["error", "vite:preloadError"]);
  });

  // Before hydration the app's chunk recovery is not armed yet; a route chunk
  // the first render needs fails as a rejected import, not a script error.
  const chunkFailure = (payload: Error) => Object.assign(new Event("vite:preloadError"), {payload}) as Event;
  const fireChunkFailure = (target: ReturnType<typeof fakeTarget>, payload: Error) =>
    target.calls.find((call) => call.type === "vite:preloadError")?.listener(chunkFailure(payload));

  it("reloads when a chunk fails to load before the app has booted", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    stop = installBootRecovery({target, reload, storage: memoryStorage(), now: () => 1_000, showStuck: vi.fn()});

    fireChunkFailure(target, new TypeError(`Failed to fetch dynamically imported module: ${location.origin}/static/route-a.js`));

    expect(reload).toHaveBeenCalledOnce();
  });

  it("leaves a chunk failure to the app's own recovery once it has booted", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    stop = installBootRecovery({target, reload, storage: memoryStorage(), isBooted: () => true, showStuck: vi.fn()});

    fireChunkFailure(target, new TypeError(`Failed to fetch dynamically imported module: ${location.origin}/static/route-a.js`));

    expect(reload).not.toHaveBeenCalled();
  });

  it("spends the same reload budget on chunk failures, then shows the stuck message", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    const showStuck = vi.fn();
    const storage = memoryStorage();
    storage.setItem("boot-recovery:reload-count", "2");
    stop = installBootRecovery({target, reload, storage, now: () => 1_000, showStuck});

    fireChunkFailure(target, new Error(`Unable to preload CSS for ${location.origin}/static/route-a.css`));

    expect(reload).not.toHaveBeenCalled();
    expect(showStuck).toHaveBeenCalledOnce();
  });

  it("stops listening when unsubscribed", () => {
    const target = fakeTarget();
    const reload = vi.fn();
    installBootRecovery({target, reload, storage: memoryStorage()})();

    target.fire(failingScript());

    expect(reload).not.toHaveBeenCalled();
  });

  it("replaces the skeleton with a message and a reload button when the retry budget is exhausted", () => {
    document.body.innerHTML = '<div class="wrap"><div>skeleton</div></div>';
    const storage = memoryStorage();
    const reload = vi.fn();
    const scheduler = fakeScheduler();
    const options = {storage, reload, schedule: scheduler.schedule};
    const first = fakeTarget();
    const firstStop = installBootRecovery({...options, target: first, now: () => 1_000});
    first.fire(failingScript());
    firstStop();

    const second = fakeTarget();
    const secondStop = installBootRecovery({...options, target: second, now: () => 2_000});
    second.fire(failingScript());
    scheduler.timers[0]!.callback();
    secondStop();

    const third = fakeTarget();
    stop = installBootRecovery({...options, target: third, now: () => 12_000});
    third.fire(failingScript());

    const wrap = document.querySelector(".wrap")!;
    expect(wrap.textContent).not.toContain("skeleton");
    const button = wrap.querySelector("button")!;
    button.click();
    expect(reload).toHaveBeenCalledTimes(3);
  });
});

describe("startup script that loads but throws", () => {
  const thrown = (filename: string) => ({target: window, filename, message: "TypeError: x is not a function"}) as unknown as Event;
  function setup(booted = () => false) {
    const target = fakeTarget();
    const timers: (() => void)[] = [];
    const reload = vi.fn();
    const report = vi.fn();
    const showStuck = vi.fn();
    const stop = installBootRecovery({
      target,
      reload,
      report,
      showStuck,
      isBooted: booted,
      storage: memoryStorage(),
      schedule: (callback) => void timers.push(callback),
    });
    const fire = (event: Event) => target.calls.find((c) => c.type === "error")?.listener(event);
    return {fire, timers, reload, report, showStuck, stop};
  }

  it("never reloads; reports and shows the stuck message if the app still has not booted a cooldown later", () => {
    const {fire, timers, reload, report, showStuck, stop} = setup();
    fire(thrown(`${location.origin}/static/index-X.js`));
    fire(thrown(`${location.origin}/static/other-Y.js`));
    expect(timers).toHaveLength(1);
    timers[0]?.();
    expect(reload).not.toHaveBeenCalled();
    expect(report).toHaveBeenCalledExactlyOnceWith(`${location.origin}/static/index-X.js`, "threw TypeError: x is not a function");
    expect(showStuck).toHaveBeenCalledOnce();
    stop();
  });

  it("waits while the page is still loading, so a slow script that boots is never reported", () => {
    const {fire, timers, report, showStuck, stop} = setup();
    const readyState = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    fire(thrown(`${location.origin}/static/index-X.js`));
    timers.shift()?.();
    expect(timers).toHaveLength(1);
    expect(report).not.toHaveBeenCalled();
    readyState.mockReturnValue("complete");
    timers.shift()?.();
    expect(report).toHaveBeenCalledOnce();
    expect(showStuck).toHaveBeenCalledOnce();
    readyState.mockRestore();
    stop();
  });

  it("stays quiet when the app boots anyway, or the error comes from another site's script", () => {
    let booted = false;
    const first = setup(() => booted);
    first.fire(thrown(`${location.origin}/static/index-X.js`));
    booted = true;
    first.timers[0]?.();
    first.stop();
    const second = setup();
    second.fire(thrown("https://cdn.example.com/static/lib.js"));
    second.stop();
    expect([...first.timers, ...second.timers]).toHaveLength(1);
    expect(first.report).not.toHaveBeenCalled();
    expect(first.showStuck).not.toHaveBeenCalled();
    expect(second.report).not.toHaveBeenCalled();
  });
});

describe("boot-failure report to Sentry", () => {
  const sentry = {dsn: "https://pubkey@o1.ingest.de.sentry.io/42", release: "abc123", environment: "production"};
  let stop = () => {};
  afterEach(() => stop());

  it("reports only after the retry budget is exhausted, not a transient failure another reload may fix", () => {
    const storage = memoryStorage();
    const scheduler = fakeScheduler();
    const order: string[] = [];
    const options = {
      storage,
      schedule: scheduler.schedule,
      reload: () => order.push("reload"),
      report: (src: string) => order.push(`report ${src}`),
    };
    const first = fakeTarget();
    const stopFirst = installBootRecovery({...options, target: first, now: () => 1_000});
    first.fire(failingScript("/static/a.js"));
    stopFirst();

    const second = fakeTarget();
    const stopSecond = installBootRecovery({...options, target: second, now: () => 2_000});
    second.fire(failingScript("/static/a.js"));
    expect(order).toEqual(["reload"]);
    scheduler.timers[0]!.callback();
    stopSecond();
    expect(order).toEqual(["reload", "reload"]);

    const third = fakeTarget();
    stop = installBootRecovery({...options, target: third, now: () => 12_000});
    third.fire(failingScript("/static/a.js"));
    expect(order).toEqual(["reload", "reload", `report ${location.origin}/static/a.js`]);
  });

  it("sends one Sentry envelope: own release, a per-release fingerprint, the path without its query", () => {
    window.history.replaceState(null, "", "/login?code=secret&state=x");
    const send = vi.fn();

    reportBootFailure(sentry, {src: `${location.origin}/static/index-X.js?token=assetsecret#fragsecret`}, send);

    expect(send).toHaveBeenCalledOnce();
    const [url, body] = send.mock.calls[0] as [string, string];
    expect(url).toBe("https://o1.ingest.de.sentry.io/api/42/envelope/?sentry_key=pubkey&sentry_version=7");
    const [header, item, event] = body.split("\n").map((line) => JSON.parse(line));
    expect(item).toEqual({type: "event"});
    expect(header.event_id).toMatch(/^[0-9a-f]{32}$/);
    expect(event).toMatchObject({
      event_id: header.event_id,
      release: "abc123",
      environment: "production",
      fingerprint: ["boot-failure", "abc123"],
      request: {url: `${location.origin}/login`},
      exception: {values: [{type: "BootFailure", value: `startup script failed to load: ${location.origin}/static/index-X.js`}]},
    });
    expect(body).not.toContain("secret");
    expect(body).not.toContain("assetsecret");
    expect(body).not.toContain("fragsecret");
  });

  it("drops query values and fragments from URLs inside a thrown error's message", () => {
    const send = vi.fn();

    reportBootFailure(
      sentry,
      {src: `${location.origin}/static/index-X.js`, detail: "threw TypeError: fetch https://api.rixl.com/v1/x?token=s3cret#frag failed"},
      send
    );

    const body = String(send.mock.calls[0]?.[1]);
    expect(body).toContain("https://api.rixl.com/v1/x failed");
    expect(body).not.toContain("s3cret");
    expect(body).not.toContain("frag");
  });

  it("drops URL query values the same way in the copy serialized into the page", () => {
    const send = vi.fn();
    // The inline script carries reportBootFailure's source alone, with nothing from this module in scope.
    const serialized = runInNewContext(`(${reportBootFailure.toString()})`, {
      ...strykerVmShims(),
      URL,
      Date,
      Math,
      JSON,
      globalThis,
      location,
      navigator,
    });

    serialized(
      sentry,
      {src: `${location.origin}/static/index-X.js`, detail: "threw Error: GET https://api.rixl.com/v1/x?token=s3cret"},
      send
    );

    expect(send).toHaveBeenCalledOnce();
    expect(String(send.mock.calls[0]?.[1])).not.toContain("s3cret");
  });

  it("cannot be closed early by a release name that contains </script>", () => {
    const script = buildBootRecoveryScript({
      dsn: "https://key@o1.ingest.de.sentry.io/42",
      release: "</script><script>alert(1)</script>",
      environment: "production",
    });

    expect(script).not.toContain("</script");
  });

  it("names a thrown error in the event", () => {
    const send = vi.fn();
    reportBootFailure(sentry, {src: `${location.origin}/static/index-X.js`, detail: "threw TypeError: boom"}, send);
    const event = JSON.parse(String(send.mock.calls[0]?.[1]).split("\n")[2] ?? "{}");
    expect(event.exception.values[0].value).toBe(`startup script threw TypeError: boom: ${location.origin}/static/index-X.js`);
  });

  it("never throws, so a blocked beacon cannot stop the stuck message", () => {
    const throwing = () => {
      throw new Error("beacon blocked");
    };
    expect(() => reportBootFailure(sentry, {src: "x"}, throwing)).not.toThrow();
    expect(() => reportBootFailure({...sentry, dsn: "not a dsn"}, {src: "x"}, throwing)).not.toThrow();
  });

  it("the serialized script reports once after retries are exhausted in bare page contexts", () => {
    const sendBeacon = vi.fn();
    const storage = memoryStorage();
    const timers: {callback: () => void; delay: number}[] = [];
    const reloads: ReturnType<typeof vi.fn>[] = [];
    const listeners: CapturedCall[][] = [];
    const installPage = () => {
      const calls: CapturedCall[] = [];
      const reload = vi.fn();
      reloads.push(reload);
      listeners.push(calls);
      const fakeWindow = {
        addEventListener: (type: string, listener: EventListener, capture?: boolean) => calls.push({type, listener, capture}),
        removeEventListener: vi.fn(),
        sessionStorage: storage,
        location: {reload, origin: location.origin, pathname: "/login"},
      };
      runInNewContext(buildBootRecoveryScript(sentry), {
        ...strykerVmShims(),
        window: fakeWindow,
        document,
        HTMLScriptElement,
        location: fakeWindow.location,
        navigator: {sendBeacon},
        setTimeout: (callback: () => void, delay: number) => timers.push({callback, delay}),
      });
      return calls[0]!.listener;
    };

    installPage()({target: failingScript("/static/a.js")} as unknown as Event);
    installPage()({target: failingScript("/static/a.js")} as unknown as Event);
    expect(sendBeacon).not.toHaveBeenCalled();
    timers[0]!.callback();
    installPage()({target: failingScript("/static/a.js")} as unknown as Event);
    listeners[2]![0]!.listener({target: failingScript("/static/b.js")} as unknown as Event);

    expect(reloads[0]).toHaveBeenCalledOnce();
    expect(reloads[1]).toHaveBeenCalledOnce();
    expect(sendBeacon).toHaveBeenCalledOnce();
    expect(sendBeacon.mock.calls[0]?.[0]).toContain("/api/42/envelope/");
  });
});

describe("BOOT_RECOVERY_SCRIPT", () => {
  it("runs standalone in a fresh context and wires the page's own globals", () => {
    // A bare sandbox proves the serialized script is self-contained: any
    // reference back to this module (an import, a constant) would be a
    // ReferenceError here, and it is what a browser sees.
    const calls: CapturedCall[] = [];
    const fakeWindow = {
      addEventListener: (type: string, listener: EventListener, capture?: boolean) => {
        calls.push({type, listener, capture});
      },
      removeEventListener: vi.fn(),
      sessionStorage: memoryStorage(),
      location: {reload: vi.fn(), origin: location.origin},
      __appBooted: false,
    };
    const sandbox = {
      ...strykerVmShims(),
      window: fakeWindow,
      document,
      HTMLScriptElement,
      HTMLLinkElement,
      location: fakeWindow.location,
      sessionStorage: fakeWindow.sessionStorage,
    };

    runInNewContext(BOOT_RECOVERY_SCRIPT, sandbox);

    expect(calls).toEqual([
      {type: "error", listener: expect.any(Function), capture: true},
      {type: "vite:preloadError", listener: expect.any(Function), capture: undefined},
    ]);
    calls[0]?.listener({target: failingScript()} as unknown as Event);
    expect(fakeWindow.location.reload).toHaveBeenCalledOnce();
  });

  it("contains no sequence that would end the HTML script element early", () => {
    expect(BOOT_RECOVERY_SCRIPT).not.toMatch(/<\/script|<!--/);
  });
});
