# StackEmu M3 (RabbitMQ) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship RabbitMQ:
- queues with ready, unacknowledged, consumers and rates;
- exchanges and bindings;
- publishing with routing key, headers and properties;
- reading messages without consuming them.

**Architecture:**
- A new Maven module, `services/rabbitmq`, implements `ServiceModule` and follows `services/kafka` layer for layer.
- Everything goes through the management plugin's HTTP API, called with the JDK `HttpClient`: listing, statistics, declaring, binding, purging, publishing and peeking (`ack_requeue_true`).
- The management port is not published on the host. StackEmu reaches it over the project network, so the plugin's own UI is never exposed and a developer's own RabbitMQ on 15672 never conflicts.
- Core gains "unpublished ports" for this purpose.
- The UI reuses `ServiceLayout`, `MetricCard` with sparklines, `PayloadEditor`/`PayloadViewer` and `ConfirmDialog` from M1–M2.

**Tech Stack:**
- Java 25, Quarkus 3.40.1, JDK `java.net.http.HttpClient` with Jackson.
- Tests only: Testcontainers `org.testcontainers:testcontainers-rabbitmq` 2.0.5 and `com.rabbitmq:amqp-client` 5.38.0, to act as an application that consumes.
- React 19, TanStack Router/Query, shadcn/ui, CodeMirror 6, MSW, Storybook, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` (§5.2–5.3, §6.2–6.6, §7 RabbitMQ, §8.4–8.7, §9 screen 3, §10, §11, §13 M3)

## Decisions that depart from the spec's wording (confirm in review)

1. **No `amqp-client` in production code (spec §10 lists `amqp-client` + management API).**
   - The management API covers every screen. That includes publishing (`routed` tells whether any queue got the message) and reading without consuming (`ackmode: ack_requeue_true`).
   - A second client would mean a second connection to manage, with its own failure modes.
   - `amqp-client` stays as a test dependency, to play the developer's application.
2. **Queue statistics by polling every 5 s, not SSE (spec §6.5 lists "estatísticas de filas" among the SSE feeds).**
   - RabbitMQ itself refreshes these statistics every 5 s (`collect_statistics_interval`), so a stream would only resend the same numbers.
   - The UI uses TanStack Query's `refetchInterval`, as the Kafka topic page already does.
3. **The management port is never published (spec §7: "habilitado no contêiner mas sem expor a UI dele").**
   - The plugin has no setting to turn off its UI alone (checked in the 4.4.2 schema), so not publishing the port is the way to keep it hidden.
   - The cost: StackEmu must run in a container to reach the API. That is the only documented way to run it.

## Global Constraints

- **Image:** `rabbitmq:4.4.2-management-alpine@sha256:2e46d2e409a5583d74a53bb8907544279d1a1330edc6352461c15100b903d3e8` (OCI index, amd64 and arm64).
  - It ships `/etc/rabbitmq/conf.d/10-defaults.conf` with `loopback_users.guest = false`, so `guest`/`guest` works across the network with no extra config.
  - It enables `rabbitmq_management` and `rabbitmq_prometheus`.
- **Ports:**
  - `amqp`: container 5672, default host 5672, published.
  - `management`: container 15672, **unpublished** (Task 1).
- **Env:** exactly `RABBITMQ_NODENAME=rabbit@localhost`. The data directory is keyed by node name, and the default name takes the container's random hostname. Without this, a recreated container would start on an empty database while the old data sits unused in the volume (verified on 4.4.2).
- **Data path:** `/var/lib/rabbitmq`.
- **Health:** `HttpCheck("management", "/api/overview", 90s)`.
  - The API answers 401 without credentials, which counts as healthy (below 500).
  - On 4.4.2 the HTTP API comes up about 4 s after AMQP, so a TCP check on 5672 would report ready too early.
- **Credentials:** `guest` / `guest`, fixed. The management API base is `http://<internal management endpoint>/api/`, with HTTP Basic auth.
- **Identity and colours:**
  - Service id `rabbitmq`, display name `RabbitMQ`, descriptor colour `#d97706`.
  - Brand colours: light `#d97706`, dark `#fbbf24`.
  - Mark: Simple Icons `rabbitmq`, CC0-1.0.
- **Connection keys:**

  | Key | Label | Value |
  |---|---|---|
  | `rabbitmq.host` | `Host` | `localhost` |
  | `rabbitmq.port` | `Port` | `<amqp host port>` |
  | `rabbitmq.username` | `Username` | `guest` |
  | `rabbitmq.password` | `Password` | `guest` |
- **Virtual host:** one, `/`, always (encoded as `%2F` in management URLs). No vhost appears in the API or UI.
- **The default exchange** has the name `""`.
  - StackEmu's REST paths and the UI call it `amq.default`, as the management API does.
  - The UI shows it as "(default exchange)".
  - It cannot be deleted or bound.
- **Reserved names:** names starting with `amq.` are reserved by RabbitMQ (creating one answers 401 "Access refused").
  - Creating such a queue or exchange is refused up front with 400 "Names starting with amq. are reserved by RabbitMQ".
  - Deleting an `amq.*` exchange is refused the same way.
- **Name rules:** queue and exchange names are 1 to 255 UTF-8 bytes. They may contain spaces, dots, `#`, `*`, `/` and non-ASCII letters.
  - Every name is percent-encoded as one path segment, both in StackEmu's REST URLs and in management URLs.
  - `/` becomes `%2F`; a space becomes `%20`, never `+`.
- **Reading never removes a message:** peeking always uses `ackmode: ack_requeue_true`, `encoding: auto`, `truncate: 50000`, and `count` 1–100 (default 10).
- **Module layout:**
  - REST lives in the module under `/api/v1/services/rabbitmq/…`.
  - UI lives in `ui/src/services/rabbitmq/`; route files only import from it.
  - Package root `io.github.erf88.stackemu.services.rabbitmq`, with layers `domain`, `application` and `adapter.rest`.
  - `application` is free of `jakarta.ws.rs` and `io.quarkus`.
- **Copy and docs:**
  - Every visible UI string goes through i18n in `en.json` and `pt-BR.json`, under a top-level `rabbitmq` key.
  - Docs ship in en and pt-BR.
- **Storybook:** every new component has a story with empty, loading, error and many-items states where they apply, and passes the a11y addon.
- **Commits:** Conventional Commits, and **no attribution trailers** in commit messages.
- **Docker tests:**
  - Tests that need Docker run only with `STACKEMU_DOCKER_TESTS=true`.
  - They run inside WSL with the proven `eclipse-temurin:25-jdk` command. The Docker daemon is never exposed on TCP.
- **Lean code:** JDK `HttpClient` and Jackson `JsonNode` directly. No generated client, no wrapper interface around the management API, no REST client extension.

## Review Focus

1. **Reading a queue must never lose, ack or reorder more than the spec warns.**
   - After "Get messages", the queue holds the same number of ready messages.
   - A second read shows `redelivered: true`.
   - The UI warns, before the first read, that reading puts messages back with the redelivered flag and may change their order.
   - Pinned in Task 5 (`peekLeavesEveryMessageInTheQueue`) and Task 8 (`warnsBeforeReadingThatOrderMayChange`).
2. **Payloads that are not UTF-8, larger than 50,000 bytes, or published with no properties.**
   - Binary payloads must arrive as base64 with a flag.
   - Truncated payloads must say so, with their real size (`payload_bytes`).
   - The management API answers `"properties": []`, an empty JSON array instead of an object, when a message has none. That must parse to empty headers and properties, never to a 500.
   - Pinned in Task 5 (`binaryLargeAndBarePayloadsSurvive`).
3. **Names with spaces, `#`, `*`, `/`, `%` and non-ASCII letters**, created by the developer's application. They must list, open, purge, bind and delete like any other name.
   - Pinned in Task 4 (`oddNamesRoundTrip` against the broker, and `oddNamesReachTheirRoutes` through the REST routes, both with `orders/eu` and `pedidos ção #1`).
   - Pinned in Task 6 (`queueLinksEncodeOddNames`).
   - **If Quarkus decodes `%2F` before matching routes** and the `/` case cannot pass, rule it in the ledger:
     - refuse `/` in names created through StackEmu, with 400;
     - show such names without a link;
     - keep every other case passing.
4. **The console calls RabbitMQ while it is starting, failed or not declared.**
   - It must get 409 `service-not-ready` with the cause, never a 500 or a hang.
   - Pinned in Task 2 (`apiAnswersServiceNotReadyWhenRabbitMqIsNotRunning`).
5. **A recreated container with `persistence: true`** (for example after changing `port:`) must keep its queues and durable messages. A developer with their own RabbitMQ on 5672 overrides `port:` and must not then collide on 15672.
   - Pinned in Task 1 (`unpublishedPortsGetNoHostBinding`).
   - Pinned in Task 3 (`dataSurvivesANewContainerOnTheSameVolume`).
   - Pinned in the e2e of Task 9 (port 35672, and only the AMQP port published).

---

## Contracts shared by several tasks

### REST API (`/api/v1/services/rabbitmq`)

| Method and path | Body | Answer |
|---|---|---|
| `GET queues` | | `QueueSummary[]` sorted by name |
| `POST queues` | `NewQueue` | 201 `QueueDetails`; 409 `conflict` if it exists |
| `GET queues/{name}` | | `QueueDetails` |
| `DELETE queues/{name}` | | 204 |
| `DELETE queues/{name}/messages` | | 204 (purge; removes ready messages only) |
| `POST queues/{name}/messages/peek` | `{count}` | `PeekedMessage[]` (oldest first, at most `count`) |
| `GET exchanges` | | `ExchangeSummary[]` sorted by name; internal exchanges (`amq.rabbitmq.*`) left out; the default exchange listed as `amq.default` |
| `POST exchanges` | `NewExchange` | 201 `ExchangeDetails`; 409 `conflict` if it exists |
| `GET exchanges/{name}` | | `ExchangeDetails` |
| `DELETE exchanges/{name}` | | 204; 400 for `amq.default` and `amq.*` |
| `POST exchanges/{name}/publish` | `OutgoingMessage` | `PublishResult` |
| `POST bindings` | `NewBinding` | 201 `BindingInfo` |
| `DELETE bindings?exchange=&queue=&propertiesKey=` | | 204 |

### Domain records (`…services.rabbitmq.domain`)

```java
record QueueSummary(String name, String type /* classic|quorum|stream */, boolean durable,
    long ready, long unacknowledged, int consumers, double publishRate, double deliverRate) {}
record QueueDetails(QueueSummary summary, Map<String, Object> arguments, List<BindingInfo> bindings) {}
record ExchangeSummary(String name, String type, boolean durable) {}
record ExchangeDetails(ExchangeSummary summary, double publishInRate, List<BindingInfo> bindings /* this exchange as source */) {}
record BindingInfo(String exchange, String queue, String routingKey, String propertiesKey) {}
record NewQueue(String name, String type /* classic (default) | quorum */, Boolean durable /* default true */) {}
record NewExchange(String name, String type /* direct|fanout|topic|headers */, Boolean durable /* default true */) {}
record NewBinding(String exchange, String queue, String routingKey /* default "" */) {}
record MessageProperties(String contentType, String correlationId, String messageId, String replyTo,
    Boolean persistent /* delivery_mode 2 */, String expiration /* ms, as text */, Integer priority, String type, String appId) {}
record OutgoingMessage(String routingKey, String payload /* UTF-8 text */, Map<String, String> headers, MessageProperties properties) {}
record PublishResult(boolean routed) {}
record Content(String text, boolean base64) {}
record PeekedMessage(String exchange, String routingKey, boolean redelivered, Content payload,
    long payloadBytes, boolean truncated, Map<String, Object> headers, Map<String, Object> properties /* without headers */) {}
record RabbitSettings(List<ExchangeDecl> exchanges, List<QueueDecl> queues) {   // services.rabbitmq in stackemu.yaml
  record ExchangeDecl(String name, String type /* default direct */) {}
  record QueueDecl(String name, String type /* default classic */, List<BindingDecl> bindings) {}
  record BindingDecl(String exchange, String routingKey /* default "" */) {}
}
```

- Compact constructors turn null lists and maps into empty ones and apply the defaults.
- Rates come from `message_stats.publish_details.rate` and `message_stats.deliver_get_details.rate`. They are 0 when `message_stats` is missing (a queue nobody has used yet).
- `exchange` in `PeekedMessage` is `amq.default` when the API answers `""`.
- `truncated` is `payloadBytes > 50000`.
- Bindings whose destination is an exchange (exchange-to-exchange) are listed with `queue` set to the destination name, and the UI marks them. They cannot be created here.

### Management API calls (verified against 4.4.2)

| Need | Call |
|---|---|
| list queues | `GET queues/%2F?columns=name,type,durable,messages_ready,messages_unacknowledged,consumers,message_stats.publish_details.rate,message_stats.deliver_get_details.rate` |
| one queue | `GET queues/%2F/{q}` (404 when missing) |
| queue bindings | `GET queues/%2F/{q}/bindings` (includes the implicit default-exchange binding, `source: ""`; leave it out) |
| declare queue | `PUT queues/%2F/{q}` `{"durable":true,"arguments":{"x-queue-type":"classic"}}`: 201 new, 204 same, 400 "inequivalent arg …" different |
| delete / purge | `DELETE queues/%2F/{q}` / `DELETE queues/%2F/{q}/contents` |
| peek | `POST queues/%2F/{q}/get` `{"count":n,"ackmode":"ack_requeue_true","encoding":"auto","truncate":50000}` → `[{payload, payload_encoding: string|base64, payload_bytes, redelivered, exchange, routing_key, properties: {…} or []}]` |
| exchanges | `GET exchanges/%2F?columns=name,type,durable,internal` / `GET exchanges/%2F/{x}` / `GET exchanges/%2F/{x}/bindings/source` |
| declare / delete exchange | `PUT exchanges/%2F/{x}` `{"type":t,"durable":true}` (same codes as queues) / `DELETE exchanges/%2F/{x}` |
| bind / unbind | `POST bindings/%2F/e/{x}/q/{q}` `{"routing_key":k}` (201, idempotent) / `DELETE bindings/%2F/e/{x}/q/{q}/{propertiesKey}` |
| publish | `POST exchanges/%2F/{x}/publish` `{"properties":{…},"routing_key":k,"payload":p,"payload_encoding":"string"}` → `{"routed":bool}` |

### Problem kinds

The M1 kinds are reused. `RabbitProblems` maps:

| Failure | Problem |
|---|---|
| `ManagementException` 404 | `not-found` 404 |
| `ManagementException` 400 whose reason contains `inequivalent arg` | `conflict` 409, detail "<name> already exists with different settings: <reason>" |
| other `ManagementException` 400 | `invalid-request` 400, with the reason |
| `ManagementException` 401/403 | `service-error` 502, "RabbitMQ refused the request: <reason>" |
| `ManagementException` 5xx | `service-error` 502, "RabbitMQ request failed: <reason>" |
| `ConnectException`, `HttpTimeoutException` (wrapped in `ManagementUnreachable`) | `service-unreachable` 503, "RabbitMQ did not answer in time: …" |

---

### Task 1: Core: unpublished ports

RabbitMQ's management API must be reachable by StackEmu, but must not appear on the host. Core gains ports that live only on the project network, without naming RabbitMQ.

**Files:**
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/module/PortSpec.java`, `ContainerSpec.java`
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/DesiredStateFactory.java`, `Orchestrator.java` (`connection`, the health wait)
- Test: `core/src/test/java/.../module/ContainerSpecTest.java`, `.../orchestration/DesiredStateFactoryTest.java`, `OrchestratorTest.java`

**Interfaces:**
- **Produces `PortSpec.unpublished(String name, int containerPort)`:** it returns a `PortSpec` with `defaultHostPort = 0` and `networkPort = containerPort`. `boolean published()` is `defaultHostPort > 0`. The record's javadoc says a host port of 0 means "never published; reachable only on the project network".
- **Produces the `ContainerSpec` rule:** the primary port (`ports.get(0)`) must be published. The compact constructor throws `IllegalArgumentException("the primary port of a service must be published")`.
- **Produces in `DesiredStateFactory`:** unpublished ports get no `PortBinding` and take no part in conflict checks.
  - The spec hash of a module without unpublished ports does not change, so running AWS and Kafka containers are not recreated.
  - `{hostPort:<unpublished>}` throws the existing "names no port" error.
- **Produces in `Orchestrator.connection(...)`:** connections are built from the module's `ContainerSpec` ports.
  - Published ports behave as today.
  - An unpublished port gets an internal endpoint `Endpoint(alias, networkPort)` only when StackEmu runs in a container, and never an external one.
- **Produces in the health wait:** when the health check's port has no internal endpoint, the service fails at once with the detail `"<display name> can be reached only when StackEmu runs in a container (port <name> is not published)"`.

- [ ] **Step 1: Write the failing tests.**
  - `ContainerSpecTest.primaryPortMustBePublished`.
  - `DesiredStateFactoryTest.unpublishedPortsGetNoHostBinding`:
    - setup: a module with ports `amqp` (5672, 5672) and `PortSpec.unpublished("management", 15672)`;
    - the request has exactly one binding, `amqp`;
    - a second module that publishes 15672 does not conflict with it.
  - `DesiredStateFactoryTest.specHashIsUnchangedForPublishedOnlyModules`: the hash of an existing test module is equal before and after this change (pin the current literal value in the test).
  - `OrchestratorTest.unpublishedPortIsReachedOnTheProjectNetwork`:
    - inside a container, `internal().get("management")` is `Endpoint(<alias>, 15672)` and `external()` has no `management`;
    - outside, `internal()` has no `management`.
  - `OrchestratorTest.healthCheckOnAnUnreachablePortFailsWithTheReason`: outside a container, a module whose `HttpCheck` names the unpublished port ends `failed` with the detail above, without waiting for the start timeout.
- [ ] **Step 2: Run** `./mvnw -B -pl core test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `./mvnw -B -pl core,runtime-docker,services/aws,services/kafka,app -am test -DskipUi`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(core): let a service keep ports on the project network only`.

### Task 2: `services/rabbitmq` module: descriptor, schema, connections, management client

**Files:**
- Create: `services/rabbitmq/pom.xml`:
  - artifact `stackemu-service-rabbitmq`;
  - deps `stackemu-core`, `quarkus-arc`, `quarkus-rest-jackson`, `microprofile-openapi-api`;
  - test deps as in `services/kafka`, plus `org.testcontainers:testcontainers-rabbitmq` and `com.rabbitmq:amqp-client:5.38.0` (test scope, version in the root `pom.xml` properties);
  - the `jandex-maven-plugin`.
- Modify: the root `pom.xml` (module `services/rabbitmq` before `app`) and `app/pom.xml` (depend on it).
- Create: `services/rabbitmq/src/main/java/io/github/erf88/stackemu/services/rabbitmq/application/RabbitModule.java`, `ManagementClient.java`, `ManagementException.java`, `ManagementUnreachable.java`.
- Create: `services/rabbitmq/src/main/java/.../adapter/rest/CurrentRabbit.java`, `RabbitProblems.java`.
- Create: `services/rabbitmq/src/main/resources/rabbitmq.schema.json`.
- Create: the domain records from "Contracts".
- Test:
  - `services/rabbitmq/src/test/java/.../application/RabbitModuleTest.java`, `ManagementClientTest.java`;
  - `.../adapter/rest/RabbitProblemsTest.java`;
  - `app/src/test/java/io/github/erf88/stackemu/app/RabbitApiTest.java`.

**Interfaces:**
- **Consumes:** `PortSpec.unpublished` (Task 1); `NotReady`, `ProblemTranslator` and `StackEmuProblem` (M1–M2).
- **Produces `RabbitModule implements ServiceModule`** (`@ApplicationScoped`), with `ID = "rabbitmq"`, `AMQP = "amqp"`, `MANAGEMENT = "management"`, `USER = "guest"` and `PASSWORD = "guest"`.
- **Produces `final class ManagementClient implements AutoCloseable`:**
  - `static ManagementClient connect(Endpoint management, String user, String password)`;
  - `JsonNode get(String path)`, `JsonNode put(String path, Object body)`, `JsonNode post(String path, Object body)`, `void delete(String path)`;
  - `static String segment(String name)`.
- **`ManagementClient` details:**
  - Paths are relative to `/api/`.
  - Timeouts: connect 5 s, request 10 s.
  - A 2xx with no body gives `NullNode`.
  - Any other status throws `ManagementException(int status, String reason)`, taking `reason` from the body's `reason` field, or the status line.
  - `ConnectException` and `HttpTimeoutException` are thrown as `ManagementUnreachable` (unchecked, with the cause).
  - `segment` percent-encodes one path segment: UTF-8 bytes, every byte outside the RFC 3986 unreserved set encoded, so `/` → `%2F` and space → `%20`.
- **Produces `@ApplicationScoped CurrentRabbit`:**
  - `ManagementClient client()` throws `NotReady.problem("RabbitMQ", state)` while RabbitMQ is not ready.
  - It caches one client per management endpoint, like `CurrentKafka`.
- **Produces `@ApplicationScoped RabbitProblems implements ProblemTranslator`**, mapping the table in "Contracts".

- [ ] **Step 1: Write the failing tests.**
  - `RabbitModuleTest.descriptorMatchesTheSpec`:
    - id, display name, colour and image with digest;
    - ports `[PortSpec("amqp", 5672, 5672), PortSpec.unpublished("management", 15672)]`;
    - env exactly `{RABBITMQ_NODENAME=rabbit@localhost}`;
    - data path `/var/lib/rabbitmq`;
    - `HttpCheck("management", "/api/overview", 90s)`.
  - `RabbitModuleTest.connectionsGiveHostPortAndCredentials`: an external `localhost:35672` gives the four keys in "Global Constraints", in that order.
  - `RabbitModuleTest.schemaAcceptsTheExampleAndRefusesBadDeclarations`:
    - the `services.rabbitmq` section of `examples/rabbitmq/stackemu.yaml` is valid (create it now with the content in Task 9);
    - invalid: `{exchanges: [{name: x, type: lol}]}`, `{queues: [{name: ""}]}`, `{queues: [{name: amq.q}]}`, `{queues: [{name: q, bindings: [{routingKey: k}]}]}` (missing exchange), `{queues: [{name: q, durable: false}]}` (unknown property).
  - `ManagementClientTest`: run against a JDK `com.sun.net.httpserver.HttpServer` on port 0.
    - `sendsBasicAuthAndJson`;
    - `encodesOddNamesAsOneSegment` (`orders/eu` → `orders%2Feu`, `pedidos ção #1` → `pedidos%20%C3%A7%C3%A3o%20%231`);
    - `turnsErrorBodiesIntoManagementException` (status and reason);
    - `aClosedPortIsUnreachable`.
  - `RabbitProblemsTest`: one case per row of the table; a non-RabbitMQ error gives empty.
  - `RabbitApiTest.apiAnswersServiceNotReadyWhenRabbitMqIsNotRunning` (`@QuarkusTest`, no Docker):
    - `GET /api/v1/services/rabbitmq/queues` answers 409 `urn:stackemu:problem:service-not-ready`, with detail `RabbitMQ is not declared in stackemu.yaml`;
    - add a placeholder `QueueResource` with this one GET so the route exists; Task 4 fills it.
- [ ] **Step 2: Run** `./mvnw -B -pl services/rabbitmq,app -am test -DskipUi`. Expected: FAIL (classes missing).
- [ ] **Step 3: Implement.**
  - **`rabbitmq.schema.json`:** `additionalProperties: false` throughout, with `description` and `x-description-pt-BR` on every property.
    - `exchanges`: array of `{name (1–255 chars, not matching ^amq\.), type (enum direct|fanout|topic|headers, default direct)}`.
    - `queues`: array of `{name (same rule), type (enum classic|quorum, default classic), bindings: [{exchange (required), routingKey (default "")}]}`.
  - **`provisioner()`:** returns a no-op `ProvisionReport` until Task 3.
- [ ] **Step 4: Regenerate.** Run `./mvnw test -DupdateSnapshots=true` (`schema/stackemu-v1.json`, `openapi/openapi.json`, the tables in `docs/*/configuration.md`), then `cd ui && npm run gen:api`.
- [ ] **Step 5: Run** `./mvnw -B verify`. Expected: BUILD SUCCESS, with `ArchitectureTest` now covering the `rabbitmq` slice.
- [ ] **Step 6: Commit** with `feat(rabbitmq): add the RabbitMQ service module`.

### Task 3: Declared exchanges, queues and bindings

**Files:**
- Create: `services/rabbitmq/src/main/java/.../application/RabbitProvisioner.java`
- Modify: `RabbitModule.java` (return it)
- Test: `services/rabbitmq/src/test/java/.../application/RabbitProvisionerIT.java`, `RabbitModuleIT.java`, `.../TestRabbit.java` (shared fixture)

**Interfaces:**
- **Consumes:** `ManagementClient`, `RabbitSettings` (Task 2).
- **Produces `RabbitProvisioner implements Provisioner`:**
  - It reads `settings` with `treeToValue` (unknown properties ignored) and uses `connection.internal().get("management")`.
  - It reports `exchange <name>` and `queue <name>` entries in `created`/`existing`, and `"<exchange|queue|binding> <name>: <reason>"` in `failed`.
- **Produces (test fixture):** `TestRabbit.start()` returns a started Testcontainers `RabbitMQContainer` on the image from "Global Constraints". `TestRabbit.management(container)` returns the `Endpoint` of its mapped HTTP port.
  - ITs use `@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")` and one container per test class.

Behaviour:
- **Order:** exchanges first, then queues, then each queue's bindings.
- **Existence:** a `GET` that answers 404 means missing; `PUT` it. Present means `existing`, and it is never re-declared.
- **Type mismatch:** when an existing exchange or queue has a different type from the declared one, it also gets a `failed` entry, `"<kind> <name>: is <actual>, stackemu.yaml declares <declared>; delete it to recreate it"`.
- **Bindings:** always `POST`ed, since the call is idempotent. A binding to an exchange that does not exist fails alone, with RabbitMQ's reason.

- [ ] **Step 1: Write the failing ITs.**
  - `RabbitProvisionerIT.createsExchangesQueuesAndBindings`:
    - input: the example's `orders` topic exchange and `orders.process` bound with `order.*.created`;
    - `created` lists both;
    - publishing `order.br.created` to `orders` through the management API answers `routed: true`.
  - `RabbitProvisionerIT.secondRunReportsExistingAndChangesNothing`.
  - `RabbitProvisionerIT.aTypeMismatchIsReportedNotApplied`:
    - setup: create `payments` as `fanout` directly, then declare it `topic`;
    - `existing` has it, `failed` has the message above, and it is still `fanout`.
  - `RabbitProvisionerIT.oneBadBindingFailsAlone`: a binding to exchange `nope` puts one `failed` entry starting with `binding orders.process`, while the queue is still `created`.
  - `RabbitModuleIT.dataSurvivesANewContainerOnTheSameVolume`:
    - setup: two `GenericContainer`s in turn, on the module's image and env, with the same named volume on `/var/lib/rabbitmq`;
    - a durable queue holding a persistent message, created in the first, is still there with 1 message in the second.
- [ ] **Step 2: Run** the ITs inside WSL with the proven command (`-Dtest='RabbitProvisionerIT,RabbitModuleIT'`). Expected: FAIL.
- [ ] **Step 3: Implement** `RabbitProvisioner`.
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(rabbitmq): declare exchanges, queues and bindings from stackemu.yaml`.

### Task 4: Queues, exchanges and bindings over REST

**Files:**
- Create: `services/rabbitmq/src/main/java/.../application/QueueOperations.java`, `ExchangeOperations.java`
- Create: `services/rabbitmq/src/main/java/.../adapter/rest/QueueResource.java` (replaces the placeholder), `ExchangeResource.java`, `BindingResource.java`
- Test: `services/rabbitmq/src/test/java/.../application/QueueOperationsIT.java`, `ExchangeOperationsIT.java`, `app/src/test/java/.../RabbitApiTest.java` (extend)

**Interfaces:**
- **Consumes:** `CurrentRabbit.client()`, `ManagementClient.segment`, the domain records.
- **Produces `QueueOperations`** (static methods taking the `ManagementClient` first, as `TopicOperations` does):
  - `List<QueueSummary> list(ManagementClient c)`;
  - `QueueDetails get(ManagementClient c, String name)`;
  - `QueueDetails create(ManagementClient c, NewQueue q)`;
  - `void delete(ManagementClient c, String name)`;
  - `void purge(ManagementClient c, String name)`.
- **Produces `ExchangeOperations`:**
  - `list`, `get`, `create(ManagementClient c, NewExchange x)`, `delete`;
  - `BindingInfo bind(ManagementClient c, NewBinding b)`;
  - `void unbind(ManagementClient c, String exchange, String queue, String propertiesKey)`.
- **Produces:** the REST routes in "Contracts" for everything but `peek` and `publish`.

Behaviour:
- `create` checks for the name first and throws a `conflict` problem with detail "<Queue|Exchange> <name> already exists" when it is there. Reserved `amq.` names fail before any call.
- `amq.default` maps to `""` wherever a name reaches the management API.
- Binding to or from `amq.default` is refused with 400 "The default exchange cannot be bound".

- [ ] **Step 1: Write the failing tests.**
  - `QueueOperationsIT.listsQueuesWithCountsAndConsumers`:
    - setup: with `amqp-client`, publish 3 messages to `work`, then hold a consumer with manual ack that takes 1 and does not ack it;
    - `list` shows `ready=2`, `unacknowledged=1`, `consumers=1`.
  - `QueueOperationsIT.createReadDeleteAndPurge`, including `create` of an existing name → 409.
  - `QueueOperationsIT.quorumQueuesAreCreatedAsQuorum` (`type: quorum`).
  - `ExchangeOperationsIT.listsWithoutInternalExchangesAndNamesTheDefault`.
  - `ExchangeOperationsIT.bindAndUnbindByPropertiesKey`.
  - `ExchangeOperationsIT.reservedNamesAreRefused` (`amq.mine` → 400, delete `amq.topic` → 400).
  - `QueueOperationsIT.oddNamesRoundTrip`: `orders/eu` and `pedidos ção #1` can be created, fetched, bound, purged and deleted against the real broker.
  - `RabbitApiTest.oddNamesReachTheirRoutes` (`@QuarkusTest`, no Docker): `GET queues/orders%2Feu`, `DELETE queues/orders%2Feu/messages` and `POST queues/pedidos%20%C3%A7%C3%A3o%20%231/messages/peek` answer 409 `service-not-ready` from the RabbitMQ resources, not 404 or 405. That proves the encoded name stays one path segment. If the `/` case cannot pass, follow Review Focus 3.
- [ ] **Step 2: Run** the tests (the unit and `@QuarkusTest` ones with Maven on Windows, the ITs inside WSL). Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `./mvnw -B -pl services/rabbitmq,app -am test -DskipUi` and the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** `openapi/openapi.json` and the UI types (`npm run gen:api`).
- [ ] **Step 6: Commit** with `feat(rabbitmq): manage queues, exchanges and bindings`.

### Task 5: Publish and read without consuming

**Files:**
- Create: `services/rabbitmq/src/main/java/.../application/Messages.java`
- Modify: `QueueResource.java` (`peek`), `ExchangeResource.java` (`publish`)
- Test: `services/rabbitmq/src/test/java/.../application/MessagesIT.java`, `MessagesTest.java`

**Interfaces:**
- **Consumes:** `ManagementClient` (Task 2).
- **Produces `Messages`:**
  - `static PublishResult publish(ManagementClient c, String exchange, OutgoingMessage m)`;
  - `static List<PeekedMessage> peek(ManagementClient c, String queue, int count)`;
  - `static PeekedMessage toPeeked(JsonNode node)`, the pure mapping, tested without Docker.
- **Publish mapping:**
  - `MessageProperties` maps to the management `properties` object (`content_type`, `correlation_id`, `message_id`, `reply_to`, `delivery_mode` 2 when `persistent` is true and 1 when false, `expiration`, `priority`, `type`, `app_id`; null fields left out). `headers` goes under `properties.headers`.
  - `count` outside 1–100 gives 400 "count must be between 1 and 100".

- [ ] **Step 1: Write the failing tests.**
  - `MessagesTest.mapsAMessageWithPropertiesAndHeaders`: from the 4.4.2 answer recorded in "Contracts".
  - `MessagesTest.emptyPropertiesArrayMeansNone`: `"properties": []` gives empty `headers` and `properties`.
  - `MessagesTest.base64PayloadIsFlagged` and `truncatedWhenLargerThanTheLimit` (`payload_bytes` 60000 → `truncated` true).
  - `MessagesIT.publishReportsWhetherAnyQueueGotIt`: `routed` is true with a matching key and false without.
  - `MessagesIT.peekLeavesEveryMessageInTheQueue`:
    - setup: publish 3 messages, then peek 2;
    - the queue still has `ready=3`;
    - a second peek of 3 shows the first two `redelivered: true`.
  - `MessagesIT.binaryLargeAndBarePayloadsSurvive`:
    - setup: with `amqp-client`, publish bytes `0xFF 0x00`, a 60,000-byte text, and a message with no properties;
    - peek returns base64 + flag, `truncated: true` with `payloadBytes: 60000`, and empty properties, all in one 200 answer.
  - `MessagesIT.headersAndPropertiesArriveAsPublished`: publish through `Messages.publish` with every `MessageProperties` field and two headers, then consume once with `amqp-client`; the `BasicProperties` match.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Regenerate** `openapi/openapi.json` and the UI types.
- [ ] **Step 6: Commit** with `feat(rabbitmq): publish messages and read them without consuming`.

### Task 6: RabbitMQ in the rail, its resource list and API hooks

**Files:**
- Create: `ui/src/services/rabbitmq/RabbitMark.tsx` (Simple Icons `rabbitmq` path), `RabbitMark.stories.tsx`, `api.ts`, `api.test.ts`, `mocks.ts`, `RabbitLayout.tsx`, `RabbitLayout.test.tsx`
- Create: `ui/src/routes/services.rabbitmq.tsx`, `services.rabbitmq.index.tsx` (the "choose a queue or exchange" screen, as Kafka's `ChooseResource`)
- Modify: `ui/src/services/manifest.ts`, `ui/src/brand/services.ts`, `ui/src/brand/README.md`, `ui/src/i18n/en.json`, `ui/src/i18n/pt-BR.json`

**Interfaces:**
- **Consumes:** `ServiceLayout` (M2); the generated API types (Tasks 2–5).
- **Produces in the manifest and brand:**
  - `serviceManifest.rabbitmq = { path: "/services/rabbitmq" }`;
  - `serviceBrands.rabbitmq`, with label `RabbitMQ`, colours light `#d97706` and dark `#fbbf24`, source `Simple Icons 15.x (rabbitmq)`, licence `CC0-1.0`.
- **Produces in `api.ts`:**
  - `rabbitKeys` (`queues`, `queue(name)`, `exchanges`, `exchange(name)`);
  - the hooks `useQueues()` (`refetchInterval` 5000), `useQueue(name)` (`refetchInterval` 5000), `useExchanges()` and `useExchange(name)`;
  - `queuePath(name)` and `exchangePath(name)`, which build router paths with the name as one encoded segment.
- **Produces:** `rabbitHandlers` and `rabbitFixtures` for MSW, used by Tasks 7–8. The fixtures include a queue named `orders/eu`.

The layout has two groups:
- **Queues:** items link to `/services/rabbitmq/queues/<name>`, the badge is the ready count, and `onCreate` opens the create-queue dialog of Task 7.
- **Exchanges:** items link to `/services/rabbitmq/exchanges/<name>`, the badge is the type, the default exchange is labelled "(default exchange)", and `onCreate` opens the create-exchange dialog of Task 8.

- [ ] **Step 1: Write the failing tests.**
  - `RabbitLayout.test.tsx`:
    - `listsQueuesWithReadyCountsAndExchangesWithTypes`;
    - `showsTheNotReadyStateWithTheCause`;
    - `queueLinksEncodeOddNames` (`orders/eu` links to `/services/rabbitmq/queues/orders%2Feu` and opens the right page).
  - `brand/services.test.ts`: the contrast test now covers RabbitMQ's two colours.
  - `ServiceRail.test.tsx` › `showsRabbitMqWhenItRuns`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the `rabbitmq.*` keys in both locales.
- [ ] **Step 4: Run** `npm run check`, `npm run typecheck`, `npm test -- --run` and `npm run test:stories`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): register RabbitMQ in the rail with its queues and exchanges`.

### Task 7: Queue page: metrics, bindings, purge, delete, create

**Files:**
- Create: `ui/src/services/rabbitmq/queues/QueuePage.tsx`, `QueueOverview.tsx`, `BindingsTable.tsx`, `AddBindingDialog.tsx`, `CreateQueueDialog.tsx`, with stories
- Create: `ui/src/routes/services.rabbitmq.queues.$queue.tsx` (search param `tab?: "overview" | "bindings" | "messages"`)
- Test: `ui/src/services/rabbitmq/queues/QueuePage.test.tsx`

**Interfaces:**
- **Produces `BindingsTable(props: { bindings: BindingInfo[]; onRemove?: (b: BindingInfo) => void })`**, shared with the exchange page (Task 8). It has exchange, queue, routing key and remove columns, and an exchange destination is marked "exchange".
- **Produces `AddBindingDialog(props: { fixed: { exchange: string } | { queue: string }; open; onOpenChange })`**, with a select for the other side (from `useExchanges`/`useQueues`, without the default exchange) and the routing key.

Behaviour:
- **Header:** the name, a type badge (classic/quorum), "durable" when durable, and three actions:
  - Publish: the Task 8 dialog, on the default exchange with routing key = queue name;
  - Purge: `ConfirmDialog`, simple confirm, with the text "Removes the <n> ready messages. Unacknowledged messages stay";
  - Delete: `ConfirmDialog` typing the name.
- **Overview:**
  - `MetricCard`s for Ready, Unacknowledged and Consumers.
  - `MetricCard`s for Publish rate and Deliver rate, with a sparkline of the last 30 polled values kept in component state; rates show one decimal and "/s".
  - The queue's `arguments` as a key/value list when not empty.
- **Bindings:** `BindingsTable` plus "Add binding" (exchange select, routing key). The implicit default-exchange binding is not listed.
- **Messages:** Task 8.
- **Create queue:** name, type (classic/quorum), durable (checked by default).

- [ ] **Step 1: Write the failing tests.**
  - `showsCountsAndRates`.
  - `ratesKeepASparklineOfRecentValues`: three answers with publish rates 1, 2, 3 give a polyline of three points.
  - `addsAndRemovesABinding` (MSW receives the exact `NewBinding`, then the `DELETE` with `propertiesKey`).
  - `purgeExplainsWhatStays`.
  - `deleteQueueNeedsItsName`.
  - `createQueueSendsTypeAndDurability`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** After a mutation, invalidate the matching `rabbitKeys`. Dialogs reset their drafts and errors on close.
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): show RabbitMQ queues with counts, rates and bindings`.

### Task 8: Read messages, publish, and the exchange page

**Files:**
- Create: `ui/src/services/rabbitmq/queues/MessagesTab.tsx`, `ui/src/services/rabbitmq/PublishDialog.tsx`, `ui/src/services/rabbitmq/exchanges/ExchangePage.tsx`, `CreateExchangeDialog.tsx`, with stories
- Create: `ui/src/routes/services.rabbitmq.exchanges.$exchange.tsx`
- Modify: `QueuePage.tsx` (the Messages tab and the Publish action)
- Test: `ui/src/services/rabbitmq/queues/MessagesTab.test.tsx`, `ui/src/services/rabbitmq/PublishDialog.test.tsx`, `ui/src/services/rabbitmq/exchanges/ExchangePage.test.tsx`

**Interfaces:**
- **Consumes:** `BindingsTable`, `AddBindingDialog` (Task 7); `PayloadEditor`, `PayloadViewer`, `ConfirmDialog`.
- **Produces `PublishDialog(props: { exchange: string; routingKey?: string; open; onOpenChange })`:**
  - Fields: routing key, payload (`PayloadEditor`), header rows (blank rows skipped), and a "Properties" section collapsed by default (content type, correlation id, message id, reply to, persistent, expiration in ms, priority 0–255, type, app id).
  - On success it shows "Routed to at least one queue" or a warning, "No queue received this message: check the routing key and bindings", and keeps the form.

Behaviour:
- **Messages tab:**
  - A warning, always visible: "Reading puts messages back in the queue marked as redelivered, and may change their order. Consumers connected right now can receive them".
  - A count input (1–100, default 10) and "Get messages".
  - The list shows exchange (default shown as "(default exchange)"), routing key, a "redelivered" badge, a payload line cut at 200 characters, and "binary" or "truncated (<size>)" marks.
  - An expanded row shows `PayloadViewer` (JSON when it parses), then headers and properties as key/value lists.
  - Nothing is fetched until the button is pressed. Pressing it again replaces the list.
- **Exchange page:**
  - Header: name, type, "durable" when durable, and the actions Publish and Delete (typing the name). The delete action is hidden for `amq.default` and `amq.*`.
  - Body: a Publish-in rate `MetricCard` with sparkline, and the outgoing bindings with "Add binding" (queue select), hidden for the default exchange.
- **Create exchange:** name, type (direct, fanout, topic, headers) and durable.

- [ ] **Step 1: Write the failing tests.**
  - `MessagesTab.test.tsx`:
    - `warnsBeforeReadingThatOrderMayChange` (the warning is shown and no request is made before the click);
    - `getsTheChosenCountAndShowsHeadersAndProperties`;
    - `marksBinaryTruncatedAndRedeliveredMessages`.
  - `PublishDialog.test.tsx`:
    - `publishesWithHeadersAndProperties` (MSW receives the exact `OutgoingMessage`, with `persistent: true` and `priority: 5`);
    - `warnsWhenNoQueueReceivedTheMessage`.
  - `ExchangePage.test.tsx`:
    - `showsBindingsAndAddsOneToAQueue`;
    - `theDefaultExchangeCannotBeDeletedOrBound`;
    - `createExchangeSendsItsType`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): read RabbitMQ messages without consuming, publish, and manage exchanges`.

### Task 9: Example, docs and end-to-end tests

**Files:**
- Create: `examples/rabbitmq/stackemu.yaml` (finalize the Task 2 version) and `e2e/fixtures/rabbitmq/stackemu.yaml`
- Create: `e2e/tests/rabbitmq.spec.ts`
- Modify: `e2e/stacks.ts` (`rabbitmq: { fixture: "rabbitmq", url: "http://localhost:17077" }`, project `e2e-rabbitmq` in `PROJECTS`)
- Create: `docs/en/services/rabbitmq.md`, `docs/pt-BR/services/rabbitmq.md`
- Modify: `README.md`, `README.pt-BR.md` (RabbitMQ row: "available"), `docs/en/getting-started.md`, `docs/pt-BR/getting-started.md` (link the RabbitMQ page)

Example content:
```yaml
version: 1
project: shop
services:
  rabbitmq:
    exchanges:
      - { name: orders, type: topic }
    queues:
      - name: orders.process
        bindings: [{ exchange: orders, routingKey: "order.*.created" }]
      - { name: orders.audit, type: quorum }
```

- The e2e fixture is the same, with `project: e2e-rabbitmq` and `port: 35672`.
- The non-default port proves the override.
- It also keeps clear of a developer's own RabbitMQ on 5672, and of its 15672 too, since StackEmu publishes no management port.

- [ ] **Step 1: Write the e2e tests** against the built image with the `rabbitmq` fixture.
  - `declared resources appear with their bindings`:
    - `orders.process` and `orders.audit` are listed;
    - the bindings tab of `orders.process` shows `orders` / `order.*.created`;
    - the overview's connection block shows port `35672`.
  - `a published message can be read and stays in the queue`:
    - publish from the `orders` exchange page with routing key `order.br.created`, a JSON payload and a header;
    - the dialog says it was routed;
    - on `orders.process` › Messages, "Get messages" shows it, and expanding it shows the header and the formatted JSON;
    - Ready still shows 1 after the next refresh.
  - `purging empties the queue`: after the confirm, Ready shows 0.
  - `only the AMQP port reaches the host`:
    - `E2E_DOCKER port stackemu-e2e-rabbitmq-rabbitmq` lists only `5672/tcp`, bound to `35672`;
    - a Node `net` connection to `localhost:35672` that sends the AMQP 0-9-1 header `AMQP\x00\x00\x09\x01` gets back a frame whose first byte is `1` (method frame: `Connection.Start`).
- [ ] **Step 2: Run** the e2e suite with the proven WSL command (`MSYS2_ENV_CONV_EXCL`, `E2E_DOCKER="wsl.exe -e docker"`, `E2E_FIXTURES_HOST_DIR=…/e2e/fixtures`). Expected: every test PASSES, the 20 existing ones included. If any fail, debug them before you continue.
- [ ] **Step 3: Write `services/rabbitmq.md`** in en and pt-BR.
  - Cover:
    - what is supported (spec §7 RabbitMQ);
    - the yaml section with the example;
    - the two addresses: `localhost:<port>` from the host, and `rabbitmq:5672` from a container on `stackemu-<project>`, with the `docker run --network` line;
    - `spring.rabbitmq.*` and `amqp://guest:guest@localhost:5672` examples;
    - what reading without consuming does to order and the redelivered flag;
    - why the management UI is not published.
  - Known limitations:
    - one vhost, `/`;
    - `guest`/`guest` only, with no TLS;
    - no streams, shovels or federation;
    - the provisioner never changes or deletes an existing exchange or queue;
    - StackEmu needs to run in a container to reach the management API.
- [ ] **Step 4: Run** `node tools/check-translations.mjs` and `./mvnw -B verify`. Expected: success.
- [ ] **Step 5: Commit** with `docs(rabbitmq): document the RabbitMQ module and cover it end to end`.

---

## Out of scope (cut on purpose)

- Virtual hosts other than `/`, users and permissions, policies, TLS. These belong to external mode (1.1) or later.
- Streams (`x-queue-type: stream`), shovels and federation.
- Live statistics over SSE (see "Decisions").
- Publishing binary payloads.
- Acking or rejecting from the console (reading always requeues).
- Exchange-to-exchange bindings (listed, not created).
- Deleting with `if-empty`/`if-unused`.
- The command palette.
