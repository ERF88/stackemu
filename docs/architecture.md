# Architecture

An arc42-lite description of StackEmu. Decisions and their alternatives are in [adr/](adr/).

## 1. Goals and constraints

StackEmu lets a developer run one image and get the local services their application needs
(AWS via MiniStack, Kafka, RabbitMQ, WireMock, more later), with the declared resources created and
one console to use them. Constraints: it runs wherever Docker runs (Docker Desktop, Docker Engine,
WSL2); it works offline once images are pulled; everything is published on `127.0.0.1`; nothing is
fetched from the internet at runtime; there are no secrets in `stackemu.yaml`.

## 2. Context

```mermaid
flowchart LR
  dev[Developer] -->|browser :7070| se
  app[Developer's application] -->|SDKs: 4566, 9092, 5672, 8089| svc
  subgraph host[Docker on the host]
    se[stackemu<br/>console + orchestrator]
    subgraph svc[Project services]
      ms[MiniStack]
      kf[Kafka]
      rb[RabbitMQ]
      wm[WireMock]
    end
  end
  se -->|Docker Engine API via socket| host
  se -->|AWS, Kafka, AMQP, HTTP clients| svc
```

StackEmu is a **control plane** ([ADR 0001](adr/0001-control-plane-with-docker-socket.md)): a
small image holding the console and the orchestrator. Through the mounted Docker socket it starts
each declared service from its official image, next to itself.

## 3. Building blocks

```mermaid
flowchart TB
  ui[ui: React SPA] -->|REST /api/v1, SSE /api/v1/events| app
  app[app: Quarkus assembly<br/>API, event stream, local-request filter, serves the UI] --> core
  app --> rd[runtime-docker<br/>Docker Engine adapter, health probe]
  rd --> core
  core[core: configuration, ServiceModule contract,<br/>reconciliation, orchestration, events]
  mods[services/*: ServiceModule beans, M1+] --> core
```

| Module | Responsibility | Rules (checked by `ArchitectureTest`) |
|---|---|---|
| `core` | Loads and validates `stackemu.yaml` against the assembled JSON Schema; turns it into a desired state; reconciles it with the containers that exist; tracks service states; publishes events | No framework, no Docker library, no other module |
| `runtime-docker` | Implements the `ContainerRuntime` and `HealthProbe` ports with docker-java and plain sockets | Depends on `core` only |
| `app` | Wires everything with CDI; exposes REST, the event stream, the schema; filters requests; serves the UI through Quinoa | The `api` package never touches Docker |
| `ui` | The console: overview now, one area per service later | Talks to the API through the generated OpenAPI client |
| `services/<id>` (M1+) | One `ServiceModule` per service: descriptor, config schema, provisioner, connection details | Never depend on each other; the core never names them |

## 4. Runtime view

### Start and reload

1. `Platform` reads `stackemu.yaml` (`ConfigLoader`): **missing**, **invalid** (each error with its
   path and line) or **loaded**.
2. `DesiredStateFactory` turns a loaded config into containers, ports, volumes and labels, and a
   `spec-hash` of each service's container spec. Two services on one host port fail here, before
   Docker is touched.
3. `Orchestrator` (one worker thread) ensures the `stackemu-<project>` network, joins it, lists
   the containers labelled with the project, and applies the `Reconciler`'s plan: **remove** what
   left the config, **adopt** what matches, **replace** what changed, **create** what is new.
4. Each started service is probed (HTTP or TCP) on a virtual thread until healthy or out of time,
   then its module provisions the declared resources. Provisioning failures make the service
   **degraded**, not failed.
5. Every state change and activity is published to `EventStream` and reaches the browser as SSE
   ([ADR 0004](adr/0004-sse-for-live-data.md)).

### Stop

On `SIGTERM` the orchestrator stops the services in reverse order, unless
`STACKEMU_KEEP_SERVICES=true`. Containers are left for the next start to adopt.

## 5. Cross-cutting concepts

- **Labels and names.** Everything StackEmu creates carries `dev.stackemu.project`,
  `dev.stackemu.service`, `dev.stackemu.version` and `dev.stackemu.spec-hash`; network
  `stackemu-<project>`, containers and volumes `stackemu-<project>-<service>`. StackEmu never
  touches a container without its project label.
- **Two ways in.** The developer's application uses the ports published on `127.0.0.1`; StackEmu,
  inside the project network, uses the service's alias and container port.
- **Errors.** Every API error is RFC 9457 `application/problem+json` with
  `type: urn:stackemu:problem:<kind>`.
- **Local-request security.** A Quarkus HTTP filter, ahead of every route, rejects hosts outside
  `STACKEMU_ALLOWED_HOSTS` (DNS rebinding) and non-JSON or cross-origin mutations (CSRF).
- **Contracts as files.** `schema/stackemu-v1.json`, `openapi/openapi.json`, the UI's
  `schema.d.ts` and the configuration reference are generated and compared by tests, so a change
  to the contract is always visible in review.
- **Internationalization.** The UI and the user documentation are English and Brazilian
  Portuguese; translation keys come from English.

## 6. Quality and tests

| Level | Tool | What it proves |
|---|---|---|
| Core | JUnit, AssertJ, in-memory fakes | Configuration, reconciliation and orchestration without Docker |
| Docker adapter | JUnit against a real daemon (`STACKEMU_DOCKER_TESTS=true`) | The adapter does what the fakes pretend |
| API | `@QuarkusTest`, REST Assured | Routes, problem responses, security filter, event stream |
| UI | Vitest, Testing Library, MSW | Components and pages in every state |
| Design system | Storybook + Vitest browser mode + axe | Every story renders and has no accessibility violation |
| End to end | Playwright against the built image | The image works as documented |

## 7. Risks

- **Docker socket access is root-equivalent.** Mitigated by local-only defaults and documented in
  [SECURITY.md](../SECURITY.md).
- **Image tags drift.** Release builds pin each service image by digest (Renovate updates them).
