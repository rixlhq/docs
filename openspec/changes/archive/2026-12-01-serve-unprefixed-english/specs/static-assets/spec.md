## MODIFIED Requirements

### Requirement: A missing hashed file is an uncached 404

A request for a file under `/static/` or `/assets/` that the serving version does not have SHALL return 404 with `Cache-Control: no-store`, including for navigation requests. Every other miss SHALL keep the configured not-found page.

#### Scenario: A chunk only the other version has

- **WHEN** a browser requests `/static/<missing>.js`
- **THEN** the response is 404 with `no-store`, so a later request can reach a build that has it

#### Scenario: An unknown page

- **WHEN** a browser requests `/nope`
- **THEN** the response is the site's 404 page
