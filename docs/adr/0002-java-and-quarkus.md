# 0002. Java 25 and Quarkus for the backend

- Status: accepted
- Date: 2026-12-07

## Context and problem

The backend orchestrates containers and talks to AWS, Kafka, RabbitMQ and HTTP services with their
client libraries.

## Options considered

- **Java 25 + Quarkus**
- **Go**
- **Node/TypeScript end to end**

## Decision

**Java 25 + Quarkus.** The most complete official clients for AWS, Kafka and RabbitMQ are Java;
the maintainer and most of the target audience work in Java; Quarkus starts fast and tests fast.
Virtual threads keep the orchestration code simple.

## Consequences

- Good: first-class clients; a familiar stack for contributors; CDI makes modules pluggable.
- Bad: a JVM image is larger than a Go binary.
- Go rejected: weaker Kafka client and a weaker fit with the audience. Node rejected: less mature
  Kafka and AMQP clients, more fragile orchestration and concurrency.
