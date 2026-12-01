/**
 * Recovers a tab whose build was replaced underneath it.
 *
 * Code is split into hashed chunks that exist only on the version that built
 * them. When a rollout rolls back (or forward) while a tab is open, the next
 * lazy import asks for a chunk the now-serving version does not have. Vite
 * reports that as `vite:preloadError`; reloading fetches the serving version's
 * HTML and chunks, which is what the user needed.
 *
 * Once the app has booted, `startChunkRecovery` reloads for every failure
 * Vite reports (before that, the inline boot-recovery script handles the same
 * event), a missing module included: not every importer has recovery of its own (fumadocs
 * loads page content through its own import). `reloadOnMissingModule` keeps a
 * `React.lazy` component (the search dialog, the video player) from rendering
 * its error while that reload lands. TanStack Router may also reload for a
 * route component; a second reload call while one is pending changes nothing.
 *
 * At most one reload per cooldown and MAX_RELOADS per budget window,
 * remembered in sessionStorage across reloads.
 */

export const RELOAD_COOLDOWN_MS = 10_000;
// Counted within a window from the last reload: a chunk missing on every
// version, or one a slow page reaches only after the cooldown, would otherwise
// reload forever, while a deploy hours later still gets its reloads.
const MAX_RELOADS = 2;
const RELOAD_BUDGET_WINDOW_MS = 10 * 60_000;

const LAST_RELOAD_KEY = "chunk-recovery:last-reload";
const RELOAD_COUNT_KEY = "chunk-recovery:reload-count";

// How browsers word a failed dynamic import; the prefixes TanStack Router's
// `isModuleNotFoundError` matches (it is not exported from react-router).
const MODULE_IMPORT_FAILURES = [
  "Failed to fetch dynamically imported module",
  "error loading dynamically imported module",
  "Importing a module script failed",
];

function isModuleImportFailure(error: Error): boolean {
  return error instanceof Error && MODULE_IMPORT_FAILURES.some((prefix) => error.message.startsWith(prefix));
}

type ChunkRecoveryOptions = {
  reload?: () => void;
  storage?: Storage;
  now?: () => number;
};

/**
 * Whether a reload may happen now, recording it if so; false when storage is
 * unusable. Storage is resolved here, inside the try: the `window.sessionStorage`
 * getter itself throws where the browser blocks site storage.
 */
function claimReload(storage: Storage | undefined, now: number): boolean {
  try {
    const store = storage ?? window.sessionStorage;
    const last = store.getItem(LAST_RELOAD_KEY);
    const sinceLast = last === null ? Infinity : now - Number(last);
    if (sinceLast < RELOAD_COOLDOWN_MS) return false;
    const count = sinceLast < RELOAD_BUDGET_WINDOW_MS ? Number(store.getItem(RELOAD_COUNT_KEY)) || 0 : 0;
    if (count >= MAX_RELOADS) return false;
    store.setItem(LAST_RELOAD_KEY, String(now));
    store.setItem(RELOAD_COUNT_KEY, String(count + 1));
    return true;
  } catch {
    return false;
  }
}

function startReload(reload: () => void): void {
  window.__chunkReloadPending = true;
  reload();
}

/**
 * Reloads the page when a chunk fails to load, within the reload budget.
 *
 * @returns the unsubscribe handle
 */
export function startChunkRecovery({
  reload = () => window.location.reload(),
  storage,
  now = Date.now,
}: ChunkRecoveryOptions = {}): () => void {
  const onPreloadError = () => {
    if (!claimReload(storage, now())) return;
    // No preventDefault: Vite would then resolve the failed import to undefined,
    // and its caller would crash on it before the reload lands.
    startReload(reload);
  };

  window.addEventListener("vite:preloadError", onPreloadError);
  // Boot recovery succeeded; later rollout failures get a fresh retry budget.
  try {
    window.sessionStorage.removeItem("boot-recovery:reload-count");
    window.sessionStorage.removeItem("boot-recovery:last-reload");
  } catch {
    // Storage being unavailable only means there was no budget to reset.
  }
  // The app's own recovery is armed; the inline boot-recovery listener stands down.
  window.__appBooted = true;
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}

/**
 * Wraps a `React.lazy` importer so a module missing after a rollback reloads
 * the page, within the reload budget, instead of rejecting into an error
 * boundary. Any other failure, or one outside the budget, still rejects.
 */
export function reloadOnMissingModule<T>(importer: () => Promise<T>, options: ChunkRecoveryOptions = {}): () => Promise<T> {
  return () =>
    importer().catch((error: Error) => {
      // Resolved here, not at definition: modules defining lazy components are also evaluated during prerender.
      const {reload = () => window.location.reload(), storage, now = Date.now} = options;
      if (!isModuleImportFailure(error)) throw error;
      // Vite reports the failure first, so startChunkRecovery may have started the reload already.
      if (!window.__chunkReloadPending) {
        if (!claimReload(storage, now())) throw error;
        startReload(reload);
      }
      // The page is going away; never settle, so nothing renders the failure first.
      return new Promise<T>(() => undefined);
    });
}
