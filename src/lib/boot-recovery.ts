import {RELOAD_COOLDOWN_MS} from "./chunk-recovery";

/**
 * Recovers a tab whose startup assets fail before the app can boot.
 *
 * During a rollout, a browser can hold HTML from one build while another build
 * serves its requests; a startup chunk then comes back as the 404 page and
 * the module never loads. startChunkRecovery cannot see that failure — it runs
 * inside the bundle that failed — so this listener is inlined into the
 * prerendered <head> via BOOT_RECOVERY_SCRIPT and runs before any bundle does.
 *
 * It allows two automatic reloads, spaced by the same cooldown as
 * chunk-recovery's and recorded under its own sessionStorage key so a boot
 * reload does not starve a later chunk recovery, and vice versa. A fast second
 * failure waits for the cooldown instead of giving up during the few seconds
 * of version skew a ramp step can cause. When the retries are exhausted — or
 * storage is unavailable — it replaces the skeleton with a message and a
 * reload button rather than looping or sitting blank. Once startChunkRecovery
 * arms (window.__appBooted), this handler stands down and the app's own
 * recovery owns later failures.
 *
 * A page whose retries are exhausted is also sent to Sentry as one event,
 * straight to the ingest endpoint: the SDK lives in the bundle that failed,
 * so without this a startup script that fails to load reports nothing. A
 * startup script that loads but throws gets no reload (it would throw again):
 * if the app still has not booted one cooldown after the page has loaded, it
 * is reported and the stuck message shown. A tab stuck on load failures gives
 * up at once on the next load failure until a boot succeeds and resets the
 * budget; the throw path uses no budget and waits the cooldown each time. The fingerprint includes the release,
 * so every release's boot failures open their own issue, first seen in that
 * release.
 *
 * installBootRecovery must stay self-contained: it is serialized into the HTML
 * with Function.prototype.toString, so anything it needs has to come through
 * its parameters' defaults, never module scope.
 */

export type BootRecoveryOptions = {
  target?: Pick<Window, "addEventListener" | "removeEventListener">;
  reload?: () => void;
  // Resolved inside claimReload's try: the sessionStorage getter itself can
  // throw (SecurityError), and a param default would die before the try.
  storage?: Storage;
  now?: () => number;
  isBooted?: () => boolean;
  cooldownMs?: number;
  maxReloads?: number;
  schedule?: (callback: () => void, delayMs: number) => void;
  showStuck?: () => void;
  report?: (src: string, detail?: string) => void;
};

// eslint-disable-next-line max-lines-per-function, complexity -- the inline script must serialize its whole recovery state machine into the HTML
export function installBootRecovery({
  target = window,
  reload = () => window.location.reload(),
  storage,
  now = Date.now,
  isBooted = () => window.__appBooted === true,
  cooldownMs = 10_000,
  maxReloads = 2,
  schedule = (callback, delayMs) => {
    setTimeout(callback, delayMs);
  },
  showStuck = () => {
    const wrap = document.querySelector(".wrap") ?? document.body ?? document.documentElement;
    wrap.textContent = "";
    const message = document.createElement("p");
    message.textContent = "Rixl could not finish loading.";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "Reload";
    retry.addEventListener("click", () => reload());
    wrap.append(message, retry);
  },
  report = () => {},
}: BootRecoveryOptions = {}): () => void {
  // Hydration re-executes this installer; register the listener only once.
  const w = target as Window & {__bootRecoveryInstalled?: boolean};
  if (w.__bootRecoveryInstalled) return () => {};
  w.__bootRecoveryInstalled = true;
  // Duplicated in startChunkRecovery's reset — the serialized copy cannot import it.
  const RELOAD_COUNT_KEY = "boot-recovery:reload-count";
  const LAST_RELOAD_KEY = "boot-recovery:last-reload";
  let active = true;
  // Reload navigation or a cooldown timer is already pending in this page, so
  // later same-load script errors are duplicates, not post-reload failures.
  let recoveryPending = false;
  const isHashedScript = (url: string): boolean =>
    (url.startsWith(`${location.origin}/assets/`) || url.startsWith(`${location.origin}/static/`)) && /\.js(\?|$)/.test(url);
  const isStartupScriptFailure = (el: EventTarget | null): el is HTMLScriptElement =>
    el instanceof HTMLScriptElement && isHashedScript(el.src);
  // A startup script that loads but throws: reloading runs the same code
  // again, so wait one cooldown in case the app boots anyway, then report.
  const isStartupThrow = (event: Event): event is ErrorEvent => {
    const {filename} = event as ErrorEvent;
    return !(event.target instanceof HTMLScriptElement) && typeof filename === "string" && isHashedScript(filename);
  };
  let throwPending = false;
  // Judged only once the page has loaded: a slow startup script may still
  // boot the app, and the stuck message must not replace HTML React is
  // about to hydrate.
  const onStartupThrow = (src: string, message: string) => {
    if (isBooted() || throwPending) return;
    throwPending = true;
    const judge = () => {
      if (!active || isBooted()) return;
      if (document.readyState !== "complete") return schedule(judge, cooldownMs);
      report(src, `threw ${message}`);
      showStuck();
    };
    schedule(judge, cooldownMs);
  };
  const readState = (store: Storage): {last: number; count: number} => ({
    count: Number(store.getItem(RELOAD_COUNT_KEY)) || 0,
    last: Number(store.getItem(LAST_RELOAD_KEY)) || 0,
  });
  const claimReload = (): boolean => {
    const time = now();
    const store = storage ?? window.sessionStorage;
    const state = readState(store);
    if (state.count >= maxReloads) return false;
    store.setItem(RELOAD_COUNT_KEY, String(state.count + 1));
    store.setItem(LAST_RELOAD_KEY, String(time));
    return true;
  };
  const stuck = (src: string) => {
    report(src);
    showStuck();
  };
  const tryReload = (src: string): void => {
    let claimed = false;
    try {
      claimed = claimReload();
    } catch {
      // Storage/reload environment failures are client-side: show the way
      // forward, but don't count them against the release in Sentry.
      return showStuck();
    }
    if (!claimed) return stuck(src);
    recoveryPending = true;
    try {
      reload();
    } catch {
      showStuck();
    }
  };
  const onResourceError = (event: Event) => {
    const el = event.target;
    if (isStartupThrow(event)) return onStartupThrow(event.filename, String(event.message));
    // <script> only: a failed module preload/link is just a lost hint — the
    // module loader still fetches the file itself, and a missing nested import
    // surfaces as an error on the importing <script>. Reloading on a preload
    // miss would restart an otherwise healthy boot.
    // Same origin only: another site's failing script must not reload our app.
    if (!isStartupScriptFailure(el)) return;
    onLoadFailure(el.src);
  };
  const onLoadFailure = (src: string) => {
    if (isBooted() || recoveryPending) return;
    try {
      const time = now();
      const store = storage ?? window.sessionStorage;
      const state = readState(store);
      if (state.count >= maxReloads) return stuck(src);
      const wait = state.last === 0 ? 0 : cooldownMs - (time - state.last);
      if (wait <= 0) return tryReload(src);
      recoveryPending = true;
      schedule(() => {
        if (!active || isBooted()) return;
        tryReload(src);
      }, wait);
    } catch {
      showStuck();
    }
  };
  // A chunk the first render imports (a route's) fails as a rejected import,
  // which Vite reports as vite:preloadError, before startChunkRecovery arms.
  const onChunkFailure = (event: Event) => {
    const message = String((event as Event & {payload?: Error}).payload?.message ?? "");
    onLoadFailure(/https?:\/\/\S+|\/\S+/.exec(message)?.[0] ?? "a chunk");
  };

  target.addEventListener("error", onResourceError, true);
  target.addEventListener("vite:preloadError", onChunkFailure);
  return () => {
    active = false;
    target.removeEventListener("error", onResourceError, true);
    target.removeEventListener("vite:preloadError", onChunkFailure);
  };
}

export type BootSentry = {dsn: string; release: string; environment: string};

/**
 * Sends one boot-failure event to Sentry's ingest endpoint. Self-contained for
 * the same reason as installBootRecovery: it is serialized into the HTML.
 */
export function reportBootFailure(
  sentry: BootSentry,
  {src, detail = ""}: {src: string; detail?: string},
  send: (url: string, body: string) => void = (url, body) => void navigator.sendBeacon(url, body)
): void {
  try {
    const dsn = /^(https?):\/\/([^@]+)@([^/]+)\/(\d+)$/.exec(sentry.dsn);
    if (!dsn) return;
    const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`.replace(/\D/g, "").padEnd(32, "0");
    const id = random.replace(/-/g, "").slice(0, 32);
    const sentAt = new Date().toISOString();
    const event = {
      event_id: id,
      timestamp: sentAt,
      platform: "javascript",
      level: "error",
      release: sentry.release,
      environment: sentry.environment,
      fingerprint: ["boot-failure", sentry.release],
      exception: {
        values: [
          {
            type: "BootFailure",
            value: `startup script ${detail ? detail.replace(/(\bhttps?:\/\/[^\s?#]*)[?#]\S*/g, "$1").slice(0, 200) : "failed to load"}: ${src.replace(/[?#].*$/, "")}`,
          },
        ],
      },
      // Path only: sign-in redirects carry `code` and `state` in the query.
      request: {url: location.origin + location.pathname},
      user: {ip_address: "{{auto}}"},
      tags: {boot_failure: "true"},
    };
    const body = [JSON.stringify({event_id: id, sent_at: sentAt}), JSON.stringify({type: "event"}), JSON.stringify(event)].join("\n");
    send(`${dsn[1]}://${dsn[3]}/api/${dsn[4]}/envelope/?sentry_key=${dsn[2]}&sentry_version=7`, body);
  } catch {
    // Reporting must never stop the reload.
  }
}

const BOOT_SENTRY: BootSentry | undefined =
  import.meta.env.PROD && import.meta.env.VITE_SENTRY_DSN && import.meta.env.VITE_SENTRY_RELEASE
    ? {dsn: import.meta.env.VITE_SENTRY_DSN, release: import.meta.env.VITE_SENTRY_RELEASE, environment: import.meta.env.MODE}
    : undefined;

/**
 * The script inlined into <head>: the installer and its literal arguments, so
 * the shipped code is exactly what the tests exercise.
 */
export const BOOT_RECOVERY_SCRIPT = buildBootRecoveryScript(BOOT_SENTRY);

export function buildBootRecoveryScript(sentry: BootSentry | undefined): string {
  // `<` escaped so no value can close the inline <script> early.
  const json = (value: BootSentry | {cooldownMs: number}) => JSON.stringify(value).replace(/</g, "\\u003c");
  const options = json({cooldownMs: RELOAD_COOLDOWN_MS});
  if (!sentry) return `(${installBootRecovery.toString()})(${options})`;
  // Once per page: several startup scripts can fail in the same load.
  const report = `((sent) => (src, detail) => sent || ((sent = true), (${reportBootFailure.toString()})(${json(sentry)}, {src, detail})))(false)`;
  return `(${installBootRecovery.toString()})(Object.assign(${options}, {report: ${report}}))`;
}
