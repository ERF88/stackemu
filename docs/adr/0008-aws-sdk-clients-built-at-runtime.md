# 0008. AWS SDK clients built at runtime

- Status: accepted
- Date: 2026-12-08

## Context and problem

The AWS module talks to MiniStack through the AWS SDK. Its endpoint is known only at runtime: it
depends on the project, the container StackEmu started, and the port the developer chose, and it
changes on reload. The quarkus-amazon-* extensions configure their clients from static
configuration at startup, so they cannot follow an endpoint that appears and changes later.

## Decision

The `services/aws` module uses the plain AWS SDK v2 with `url-connection-client`, and builds one
set of clients per endpoint (`AwsClients.connect`) when the service is ready; a new endpoint
replaces and closes the old clients. SDK client and model types are the application layer's port
vocabulary: there are no wrapper interfaces around them. This amends spec §10's "via
quarkus-amazon-*".

## Options considered

- **Plain SDK v2, clients built per endpoint** (chosen).
- **quarkus-amazon-* extensions:** native-image support and config for free, but the endpoint is
  fixed at startup.
- **Our own client interfaces over the SDK:** easier fakes, but a second vocabulary to keep in
  step with the SDK for no gain; the module's tests run against MiniStack instead.

## Consequences

- Good: clients follow the running service; the dependency tree stays small (no Apache or Netty
  HTTP client).
- Bad: no native-image metadata for the SDK, so the image runs on the JVM.
- Bad: a module that needs a cross-cutting client (another SDK, retries, metrics) writes its own
  builder, as this one does.
