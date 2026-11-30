/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_SENTRY_RELEASE?: string;
}

interface Window {
  /** Set by startChunkRecovery once the app's own missing-chunk recovery is armed; the inline boot-recovery listener stands down afterwards. */
  __appBooted?: boolean;
  /** Set when chunk recovery has started a reload this page; a lazy import that fails then waits for it. */
  __chunkReloadPending?: boolean;
}
