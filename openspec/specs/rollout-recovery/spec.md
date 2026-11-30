# rollout-recovery Specification

## Purpose

TBD - created by archiving change rollout-recovery. Update Purpose after archive.

## Requirements

### Requirement: A startup script that fails to load is retried, then reported

When a hashed startup script fails to load before the app boots, the page SHALL reload, at most twice per sequence. After that it SHALL show a message with a Reload button instead of looping. It SHALL send one Sentry event per page, tagged `boot_failure: "true"`, whose URLs carry no query or fragment.

#### Scenario: A script missing for one load

- **WHEN** the entry script 404s once and then loads
- **THEN** the page reloads once and boots

#### Scenario: A script missing on every load

- **WHEN** the entry script keeps failing
- **THEN** the page reloads twice, then shows the message and sends one boot-failure event

### Requirement: A chunk missing after boot reloads the page once per cooldown

After the app boots, a chunk that fails to load SHALL reload the page at most once per 10-second cooldown, kept in session storage across the reload. That covers JavaScript modules, stylesheets, page content and lazy components. A lazy component SHALL NOT render its error while that reload is pending. Where session storage is blocked, the app SHALL still boot and SHALL NOT reload.

#### Scenario: Page content missing during a rollout

- **WHEN** a reader navigates to a page whose content chunk the serving version lacks
- **THEN** the page reloads once

#### Scenario: A chunk missing on every version

- **WHEN** the chunk is still missing after the reload, within the cooldown
- **THEN** the page does not reload again
