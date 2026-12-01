## Why

After boot, `src/lib/chunk-recovery.ts` reloads at most once per 10-second cooldown, with no limit on the number of reloads. A page that reaches a missing chunk more than 10 seconds after each load, such as a slow connection or a reader who opens search more than 10 seconds apart, reloads every time, forever. The same module in the embed and landing apps had the same loop, measured by running the module with a failure on every load more than 10 seconds apart: it reloaded every time.

## What Changes

- Chunk recovery reloads at most twice within 10 minutes of the last reload, kept in session storage, as well as once per cooldown. A deploy later than that gets its reloads again.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `rollout-recovery`: the post-boot chunk requirement gains the reload budget.

## Non-goals

- Boot recovery (`src/lib/boot-recovery.ts`). It already stops after two reloads.
- Separate budgets per page or per failure.

## Acceptance

- A chunk that fails on every page load reloads at most twice per 10 minutes, not on every load.
- A chunk failure more than 10 minutes after the last reload still reloads.
