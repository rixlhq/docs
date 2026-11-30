## 1. Static assets

- [x] 1.1 Serve hashed output from /static with an immutable cache, and 404 `no-store` on misses. Evidence: `src/worker/__tests__/assets-miss.test.ts` (6 tests pass); `vp run build`.

## 2. Recovery

- [x] 2.1 Boot recovery and the boot-failure report. Evidence: `src/lib/__tests__/boot-recovery.test.ts` passes, including "drops URL query values the same way in the copy serialized into the page".
- [x] 2.2 Inline script first in the head, and chunk recovery armed once. Evidence: `src/routes/__tests__/root.test.tsx` (2 tests pass). Deleting either wiring line fails them.
- [x] 2.3 Every chunk failure reloads once per cooldown, and lazy components wait for it. Evidence: `src/lib/__tests__/chunk-recovery.test.ts` and `src/components/__tests__/lazy-chunk-recovery.test.ts` pass.

## 3. Rollout and rollback

- [x] 3.1 Vendor the action and record its provenance. Evidence: `.github/actions/cloudflare/README.md`; `vp run test:actions` passes.
- [x] 3.2 Rollback refuses after any restore without a version id. Evidence: `test/resolve-target.test.sh` passes, and rewording a message in its source script fails it.
- [x] 3.3 Skip the rate comparison without a baseline. Evidence: `test/sentry-verdict.test.sh` passes.
- [ ] 3.4 First real rollout goes green. Not done yet: it needs this change merged, and it runs on `main`.
