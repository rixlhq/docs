## 1. Chunk recovery limits

- [x] 1.1 At most two reloads per 10 minutes, and reloads again once 10 minutes have passed since the last. Evidence: `src/lib/__tests__/chunk-recovery.test.ts`, "allows at most two reloads per 10 minutes when a chunk fails on every page load", "blocks a third reload until 10 minutes after the last one" and "reloads again once 10 minutes have passed since the last reload" pass; removing the limit, raising it to 50, resetting the count when recovery arms, never resetting it, or a 1-minute or 12-hour window each fails one of them.
