# 0001. A control plane that starts services through the Docker socket

- Status: accepted
- Date: 2026-12-07

## Context and problem

Developers want one command that gives them AWS, Kafka, RabbitMQ and WireMock locally, without
writing a Compose file, and without downloading services their project does not use.

## Options considered

- **A. One image with every service inside**, run by a supervisor.
- **B. A small control-plane image** that receives the Docker socket and starts only the declared
  services, each from its official image.
- **C. A CLI that generates and runs a Compose file.**

## Decision

**B.** It is the only option that is "just run the image" and also downloads only what the project
declares. Each service keeps its own version and release cycle; the model is the one Testcontainers
users already know.

## Consequences

- Good: small download; independent service versions; nothing to install besides Docker.
- Bad: socket access is root-equivalent on the host. Mitigated by local-only defaults, strict
  labels, and [SECURITY.md](../../SECURITY.md).
- A rejected: over 2 GB, every service update forces a new image, processes compete in one
  container. C rejected: requires installing a binary, and the console becomes one more service.
