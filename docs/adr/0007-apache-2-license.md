# 0007. Apache License 2.0

- Status: accepted
- Date: 2026-12-07

## Context and problem

StackEmu is open to use and contribution, including by companies that standardize their teams'
environments on it.

## Options considered

- **Apache-2.0**
- **MIT**
- **A copyleft license (GPL, AGPL)**

## Decision

**Apache-2.0.** It allows commercial use, includes an explicit patent grant, and is the norm for
infrastructure tooling (Testcontainers, Kafka, Quarkus).

## Consequences

- Good: no friction for companies; patent protection for users and contributors.
- Bad: forks may stay closed. MIT rejected for lacking the patent grant; copyleft rejected because
  it would discourage the adoption the project depends on.
