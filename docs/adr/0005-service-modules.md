# 0005. Services as modules behind one contract

- Status: accepted
- Date: 2026-12-07

## Context and problem

StackEmu should grow from four services to many (Redis, PostgreSQL, Mailpit, Keycloak…) without
the core learning each one by name.

## Decision

Every service implements `ServiceModule` (`core`): a descriptor (id, name, color, image, ports,
environment, volumes, health check), the JSON Schema of its `stackemu.yaml` section, a provisioner
that creates declared resources idempotently, and the connection details the application needs.
Modules are CDI beans discovered on the classpath. They receive a `ServiceConnection` and never
know whether StackEmu started the service or it lives elsewhere (the `external` mode of 1.1).

## Options considered

- **A contract per module, discovered at runtime** (chosen).
- **A switch over known services in the core:** simpler now, but every service touches the core.
- **Out-of-process plugins:** stronger isolation, much more machinery than the project needs.

## Consequences

- Good: a new service is one module and one UI folder; architecture tests keep modules apart.
- Bad: the contract must be right early; Kafka (M2) is the first real test of it.
