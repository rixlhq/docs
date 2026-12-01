## Decisions

### D1. Limit: two reloads within a 10-minute window, on top of the cooldown

- **Chosen:** count reloads in session storage (`chunk-recovery:reload-count`), stop at `MAX_RELOADS` (2), and start the count again once `RELOAD_BUDGET_WINDOW_MS` (10 minutes) has passed since the last reload. The cooldown stays.
- **Alternatives considered:**
  - Cooldown only (before this change). It lost: a failure later than 10 seconds after each load reloads without end.
  - Two reloads per tab, never reset. It lost in review: three page loads a day apart, each with one chunk failure and shared storage, reloaded 2 of 3 times, so a long-lived tab got no recovery from its third deploy on (measured).
  - Reset the count when the app boots. It lost: a post-boot failure happens after every boot, so the count would never reach the limit.
  - One reload per session. It lost for the same reason as "never reset", one deploy sooner.
- **Dropped:** "two per tab, never reset" was written first and replaced after review (above).
- **Why 2 and 10 minutes (inferred, not measured on real traffic):** two reloads cover a ramp step and a rollback, the version changes one visitor is expected to see in one rollout. A page that fails soon after every load then reloads twice per 10 minutes, about 12 times an hour instead of on every load. Ten minutes is short enough that a third version change later the same day gets its reloads again. A 1-minute window would let that page reload about once a minute; a window of hours would deny recovery to a third version change within those hours.
- **Limit:** the budget slows a loop, it does not end it. A failure that comes back less often than every 10 minutes, such as a dialog the user opens every quarter of an hour, reloads every time.
- **Evidence:** `src/lib/__tests__/chunk-recovery.test.ts`. "allows at most two reloads per 10 minutes when a chunk fails on every page load" re-arms recovery on each simulated load with shared storage, and fails when the limit is removed, raised to 50 or reset on each load. "blocks a third reload until 10 minutes after the last one" and "reloads again once 10 minutes have passed since the last reload" fail when the window is 1 minute, 12 hours or never ends.

### D2. Offline: no special case

- **Chosen:** a chunk failure while offline is handled like any other, within the budget, so at most two reloads land on the browser's offline page.
- **Alternatives considered:**
  - Skip the reload while `navigator.onLine` is `false`. It lost: MDN calls the property "inherently unreliable" and says not to disable features based on it; on Windows it can read offline behind a VPN or firewall while the network works, which would turn recovery off for those readers.
  - Wait for the `online` event and reload then. It lost: more code for a rare case, and the reload would interrupt a reader who had moved on.
- **Dropped:** the `navigator.onLine` check was written first and removed after review, on the MDN page below.
- **Evidence:** the MDN page above; the reload budget bounds the offline case to two reloads.
