# 0003. A React SPA over a REST API described by OpenAPI

- Status: accepted
- Date: 2026-12-07

## Context and problem

The console needs live, dense screens (Kafka messages, queue stats, the WireMock journal) and an
API that a CLI or automation could also use.

## Options considered

- **Server-rendered pages (Qute + htmx)**, as in the prototype.
- **A React + TypeScript SPA over REST/OpenAPI and SSE**, served by Quarkus.

## Decision

**The SPA.** The API is described by OpenAPI (SmallRye), committed as `openapi/openapi.json`; the
UI's TypeScript types are generated from it (`openapi-typescript`, `openapi-fetch`), so using a
route or field that does not exist fails the build. Quinoa builds the UI and Quarkus serves it.

## Consequences

- Good: a reusable API; accessible components (shadcn/ui on Radix); live data is natural.
- Bad: two languages and a frontend build.
- Server rendering rejected: live screens become expensive and there is no reusable API; the
  prototype had reached 7,800 lines of its own CSS and TypeScript.
