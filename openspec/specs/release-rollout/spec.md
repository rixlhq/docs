# release-rollout Specification

## Purpose

TBD - created by archiving change rollout-recovery. Update Purpose after archive.

## Requirements

### Requirement: A new version boots in a browser before it gets traffic

A new version SHALL be added at 0%. Headless Chromium SHALL load the boot-check URLs on that version and wait for `window.__appBooted` and a `main h1`, with the build id matching the version's tag. Otherwise the version SHALL be rejected before any user traffic.

#### Scenario: A version that does not boot

- **WHEN** the boot check fails at 0%
- **THEN** the rollout restores the old version and stops

### Requirement: A manual rollback never restores the wrong release by default

When the serving version was put back by a restore (a cancelled rollout's cleanup, the rollout's own rollback or rejection, or a manual rollback), Rollback without a version id SHALL change nothing, say that traffic is already on the restored version, and list the older versions it could pass as the version id.

#### Scenario: Rerun after an automatic rollback

- **WHEN** the rollout rolled back to the old version and a person runs Rollback with no version id
- **THEN** it exits with an error and the deployment is unchanged
- **AND** the error names the version serving and the older versions that served 100%

### Requirement: The error-rate gate needs a baseline

The error-rate comparison SHALL be skipped when the old release recorded no sessions or the serving version has no tag. The gate SHALL say so in the log, since a quiet window reads the same as a release that predates Sentry. New issues reaching `SENTRY_MIN_USERS` users SHALL still roll back.

#### Scenario: The first release with Sentry

- **WHEN** the old release sent no sessions and the new one has three errored sessions
- **THEN** the rollout does not roll back on the rate
