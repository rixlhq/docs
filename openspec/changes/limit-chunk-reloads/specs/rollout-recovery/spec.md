## MODIFIED Requirements

### Requirement: A chunk missing after boot reloads the page once per cooldown

After the app boots, a chunk that fails to load SHALL reload the page at most once per 10-second cooldown and at most twice within 10 minutes of the last reload, both kept in session storage across the reload. That covers JavaScript modules, stylesheets, page content and lazy components. A lazy component whose module is missing SHALL NOT render its error while that reload is pending. Where session storage is blocked, the app SHALL still boot and SHALL NOT reload.

#### Scenario: Page content missing during a rollout

- **WHEN** a reader navigates to a page whose content chunk the serving version lacks, with reloads left in the budget
- **THEN** the page reloads once

#### Scenario: A chunk missing on every version

- **WHEN** the chunk is still missing after the reload, within the cooldown
- **THEN** the page does not reload again

#### Scenario: A chunk that fails on every page load

- **WHEN** a chunk fails after the cooldown on each load, within 10 minutes of the last reload
- **THEN** the page reloads twice, then not again

#### Scenario: A later deploy in a long-lived tab

- **WHEN** a chunk fails more than 10 minutes after the last of two reloads
- **THEN** the page reloads again
