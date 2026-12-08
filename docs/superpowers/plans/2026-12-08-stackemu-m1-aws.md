# StackEmu M1 (AWS) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the first service module, AWS on MiniStack (S3, SQS, SNS, DynamoDB), with its console pages, and close the M0 items that only a real service makes reachable.

**Architecture:** A new Maven module `services/aws` implements `ServiceModule`. Its domain is plain records. Its application layer drives the AWS SDK v2 directly, with SDK clients as its port vocabulary (no wrapper interfaces). Its REST adapter exposes thin JAX-RS resources under `/api/v1/services/aws/…`. It reaches the running container through a new `Orchestrator.connection(id)`, and it maps SDK errors to problem+json through a core `ProblemTranslator` SPI. The UI adds a service manifest, an AWS layout (resource list plus outlet), four resource areas, and the shared components spec §8.6 names for M1.

**Tech Stack:** Java 25, Quarkus 3.40.1, AWS SDK v2 (BOM, `url-connection-client`), Testcontainers, ArchUnit. React 19, TanStack Router/Query, shadcn/ui, CodeMirror 6 via `@uiw/react-codemirror`, MSW, Storybook, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` (§6.2–6.4, §7 AWS, §8.5–8.7, §10, §11, §13 M1)

## Global Constraints

- Image `ministackorg/ministack:1.5.25@sha256:1754efa38cac6fbaa696d9ce0fe30cd28f74e67e4ba60167a8a96bd167dfd9b1`; port `aws` 4566→4566; health `GET /_ministack/health`.
- MiniStack env: `SERVICES=s3,sqs,sns,dynamodb`, `PERSIST_STATE=1`, `S3_PERSIST=1`, `STATE_DIR=/data/state`, `S3_DATA_DIR=/data/s3`; data path `/data`.
- Region `us-east-1`; credentials `test`/`test`; S3 path-style addressing.
- Service id `aws`, display name `AWS`, color `#ea580c`.
- Module REST lives in the module, under `/api/v1/services/aws/…` (spec §6.3).
- Module UI lives in `ui/src/services/aws/`; route files in `ui/src/routes/` only import from it.
- Package root `io.github.erf88.stackemu.services.aws`, with layers `domain`, `application` and `adapter.rest` (spec §6.4).
- Core never names a service; no service module depends on another module, or on `app` or `runtime`.
- Every visible UI string goes through i18n in `en.json` and `pt-BR.json`, under a top-level `aws` key; docs ship in en and pt-BR.
- Every new component has a Storybook story with empty, loading, error and many-items states where they apply, and passes the a11y addon.
- Conventional Commits, and **no attribution trailers** in commit messages.
- Tests that need Docker run only with `STACKEMU_DOCKER_TESTS=true`. They run inside WSL; the Docker daemon is never exposed on TCP.
- Lean code: use SDK, Quarkus and TanStack APIs directly. Port the prototype's behaviour, not its code. Cut from the prototype: object versions, presigned share links, the operations inventory and JDBC store, and the raster preview worker.

## Review Focus

1. **An S3 object with SVG or HTML content opened through the content URL** must not run script in the console's origin. The content endpoint always sends `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`. Pinned in Task 7 (`contentResponseIsSandboxed`).
2. **Object keys with spaces, `+`, `%`, `?`, `#`, unicode and nested `/`** must survive upload, listing, preview, download and delete. Pinned in Task 7 (`keysWithSpecialCharactersRoundTrip`) and in the e2e test of Task 17.
3. **The console calls the AWS API while the service is starting, failed or not declared.** It must get 409 `service-not-ready`, never a 500 or a hang, and the UI shows the cause with a next action. Pinned in Task 4 (`apiAnswersServiceNotReadyWhenAwsIsNotRunning`) and Task 12 (`AwsLayout shows the not-ready state`).
4. **DynamoDB numbers beyond double precision, and empty sets** must round-trip exactly or be refused with 400. Precision example: `12345678901234567890.123`. Pinned in Task 6.
5. **A declared resource fails while others succeed** (for example a subscription to an undeclared queue). The other resources are created, the service is `degraded`, and the detail names the resource and the reason. Pinned in Task 5 (`subscriptionToMissingQueueFailsOnlyThatResource`).

---

## Contracts shared by several tasks

### REST API (`/api/v1/services/aws`)

| Method and path | Body | Answer |
|---|---|---|
| `GET s3/buckets` | | `Bucket[]` |
| `POST s3/buckets` | `{name}` | 201 `Bucket` |
| `DELETE s3/buckets/{bucket}` | | 204; 409 `conflict` if not empty |
| `GET s3/buckets/{bucket}/objects?prefix=&token=` | | `ObjectListing` (delimiter `/`, 200 keys a page) |
| `PUT s3/buckets/{bucket}/objects?key=` | raw bytes, `Content-Type` | 204 |
| `GET s3/buckets/{bucket}/objects/metadata?key=` | | `ObjectDetails` |
| `GET s3/buckets/{bucket}/objects/content?key=&download=` | | the bytes, streamed |
| `DELETE s3/buckets/{bucket}/objects?key=` | | 204 |
| `GET sqs/queues` | | `Queue[]` |
| `POST sqs/queues` | `{name, attributes?}` | 201 `Queue` |
| `GET sqs/queues/{name}` | | `Queue` |
| `PATCH sqs/queues/{name}` | `{attributes}` | `Queue` |
| `POST sqs/queues/{name}/purge` | | 204 |
| `DELETE sqs/queues/{name}` | | 204 |
| `POST sqs/queues/{name}/messages` | `OutgoingMessage` | `{messageId}` |
| `POST sqs/queues/{name}/messages/receive` | `{max, visibilityTimeout}` | `Message[]` |
| `DELETE sqs/queues/{name}/messages?receiptHandle=` | | 204 |
| `GET sns/topics` | | `Topic[]` |
| `POST sns/topics` | `{name}` | 201 `Topic` |
| `DELETE sns/topics/{name}` | | 204 |
| `GET sns/topics/{name}/subscriptions` | | `Subscription[]` |
| `POST sns/topics/{name}/subscriptions` | `{queue}` | 201 `Subscription` |
| `DELETE sns/subscriptions?arn=` | | 204 |
| `POST sns/topics/{name}/messages` | `Publication` | `{messageId}` |
| `GET dynamodb/tables` | | `Table[]` |
| `POST dynamodb/tables` | `{name, partitionKey, sortKey?}` | 201 `Table` |
| `GET dynamodb/tables/{name}` | | `Table` |
| `DELETE dynamodb/tables/{name}` | | 204 |
| `GET dynamodb/tables/{name}/items?limit=&cursor=` | | `ItemPage` (limit 1–100, default 50) |
| `PUT dynamodb/tables/{name}/items` | tagged item | 204 |
| `DELETE dynamodb/tables/{name}/items?key=` | tagged key as JSON text | 204 |

### Domain records (`…services.aws.domain`)

```java
record Bucket(String name, Instant createdAt) {}
record ObjectSummary(String key, long size, Instant lastModified, String etag) {}
record ObjectListing(List<String> prefixes, List<ObjectSummary> objects, String nextToken) {}
record ObjectDetails(String key, long size, String contentType, Instant lastModified, String etag, Map<String, String> metadata) {}
record DeadLetterTarget(String queueName, int maxReceiveCount) {}
record Queue(String name, String url, boolean fifo, long messages, long inFlight, long delayed, DeadLetterTarget deadLetter /* nullable */, Map<String, String> attributes) {}
record MessageAttribute(String type /* String|Number|Binary */, String value /* base64 when Binary */) {}
record OutgoingMessage(String body, Map<String, MessageAttribute> attributes, String groupId, String deduplicationId, Integer delaySeconds) {}
record Message(String messageId, String receiptHandle, String body, Map<String, String> attributes, Map<String, MessageAttribute> messageAttributes) {}
record Topic(String name, String arn, boolean fifo, int subscriptions) {}
record Subscription(String arn, String protocol, String endpoint) {}
record Publication(String message, String subject, boolean structured, Map<String, MessageAttribute> attributes, String groupId, String deduplicationId) {}
record KeyAttribute(String name, String type /* S|N|B */) {}
record Table(String name, String status, long itemCount, KeyAttribute partitionKey, KeyAttribute sortKey /* nullable */) {}
record AwsSettings(S3 s3, Sqs sqs, Sns sns, Dynamodb dynamodb) {   // services.aws in stackemu.yaml
  record S3(List<String> buckets) {}
  record Sqs(List<QueueDecl> queues) {}
  record QueueDecl(String name, boolean fifo) {}
  record Sns(List<TopicDecl> topics) {}
  record TopicDecl(String name, List<SubscriptionDecl> subscriptions) {}
  record SubscriptionDecl(String queue) {}
  record Dynamodb(List<TableDecl> tables) {}
  record TableDecl(String name, KeyAttribute partitionKey, KeyAttribute sortKey) {}
}
```

Each record's compact constructor turns null lists and maps into empty ones; `AwsSettings` turns null sections into empty sections. FIFO is decided by the name ending in `.fifo`, through `static boolean isFifo(String name)` on `Queue`. The schema in Task 4 keeps `fifo` consistent with the name.

### Problem kinds added in M1

`service-not-ready` 409, `not-found` 404, `conflict` 409, `invalid-request` 400, `service-error` 502, `service-unreachable` 503.

---

### Task 1: Orchestrator lifecycle fixes and connection lookup

Closes the M0 rulings and minors that a real service makes reachable:
- a removed service lingers in the UI;
- a reload flickers ready → starting → ready;
- `PORT_CONFLICT` marks running services `stopped` and gives no hint.

It also adds the connection lookup that the module API needs.

**Files:**
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/Orchestrator.java`
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/event/PlatformEvent.java`
- Modify: `app/src/main/java/io/github/erf88/stackemu/app/api/EventStream.java` (if it lists event names)
- Modify: `ui/src/features/overview/useEventStream.ts`, `ui/src/features/overview/usePlatform.ts` (the reload mutation)
- Test: `core/src/test/java/io/github/erf88/stackemu/core/orchestration/OrchestratorTest.java`, `ui/src/features/overview/useEventStream.test.ts`, `ui/src/features/overview/OverviewPage.test.tsx`

**Interfaces:**
- Produces: `PlatformEvent.ServiceRemoved(String serviceId)` (SSE event name `serviceRemoved`, data `{serviceId}`).
- Produces: `Optional<ServiceConnection> Orchestrator.connection(String serviceId)`. It is present only while the service is `READY` or `DEGRADED`, and it is built the same way `waitAndProvision` builds it.

- [ ] **Step 1: Write the failing core tests** in `OrchestratorTest`, using `FakeContainerRuntime` and a test module:
  - `removingAServicePublishesServiceRemoved`: apply `{a, b}`, then apply `{a}`. The events contain `new ServiceRemoved("b")`, and `states()` has no `b`.
  - `reloadOfAReadyServiceStaysReadyAndRecordsNoNewReadyActivity`: apply `{a}` until ready, then apply the same config again. The published `ServiceStateChanged` events for `a` after the second apply never have status `STARTING`. Exactly one `activity.serviceReady` is recorded in total.
  - `portConflictLeavesOtherServicesAsTheyWere`: apply `{a}` until ready, then apply `{a, b, c}` with `b` and `c` both on host port 9000. `a` stays `READY`. `b` and `c` are `FAILED` with cause `PORT_CONFLICT` and the detail `"host port 9000 is declared by b and c; give one of them another port: under services.<id> in stackemu.yaml"`.
  - `connectionIsPresentOnlyWhileReadyOrDegraded`: before apply it is empty. After ready, `connection("a").orElseThrow().internal()` has the module's port name. After a removal it is empty again.
- [ ] **Step 2: Run** `./mvnw -pl core test -Dtest=OrchestratorTest`. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement.**
  - `remove()` and `forgetAllBut()` publish `ServiceRemoved` for every id they drop.
  - `waitAndProvision` sets `STARTING` only when the service is not already `READY` or `DEGRADED`. It records `activity.serviceReady` only on a transition into `READY`.
  - The `PortConflictException` branch fails the conflicting ids with the message above (names sorted, joined with " and ") and leaves the other ids untouched. Add `int port()` to `PortConflictException` if it is missing.
  - `connection(id)` reads `current`, `containerIds` and `states`.
- [ ] **Step 4: Run** the core tests. Expected: PASS.
- [ ] **Step 5: Write the failing UI tests.**
  - `useEventStream.test.ts` › `serviceRemoved drops the service from the cached platform view`.
  - `OverviewPage.test.tsx` › `reload refetches instead of writing its response over newer state`. The MSW reload handler answers a stale view; the test asserts that a follow-up `GET /api/v1/platform` happened and that the newer state is shown.
- [ ] **Step 6: Implement.** Handle `serviceRemoved` with `queryClient.setQueryData` filtering `services`. The reload mutation's `onSuccess` becomes `queryClient.invalidateQueries({queryKey: platformKey})`.
- [ ] **Step 7: Regenerate and verify.** Run `./mvnw test -DupdateSnapshots=true`, then `cd ui && npm run gen:api`, then `./mvnw verify`. Expected: BUILD SUCCESS, and the OpenAPI diff shows only the new event.
- [ ] **Step 8: Commit** with `fix(core): publish service removal, keep ready services steady on reload, explain port conflicts`.

### Task 2: Shutdown with an overall deadline

**Files:**
- Modify: `core/.../orchestration/Orchestrator.java`, `core/.../orchestration/OrchestratorSettings.java`
- Modify: `app/src/main/java/io/github/erf88/stackemu/app/Platform.java`, `app/.../StackEmuConfig.java`, the producer that builds `OrchestratorSettings`
- Modify: `docs/en/getting-started.md`, `docs/pt-BR/getting-started.md`, `README.md`, `README.pt-BR.md` (if present)
- Test: `OrchestratorTest`

**Interfaces:**
- Produces: `void Orchestrator.shutdown()`, which replaces `stopAll()`.
- Produces: `OrchestratorSettings(boolean keepServices, Duration stopTimeout, Duration pollInterval, Duration shutdownTimeout)`. Defaults: 10 s, 500 ms, 25 s. Config key `stackemu.shutdown-timeout`.

- [ ] **Step 1: Write the failing tests.**
  - `shutdownWaitsForAnInFlightApplyThenStopsWhatItStarted`: the fake's create blocks on a latch. Start apply and call `shutdown()` on another thread, then release the latch. The container is stopped, and no container is created after `shutdown()` returns.
  - `applyAfterShutdownDoesNothing`: after `shutdown()`, `apply(config).join()` creates no container.
  - `shutdownStopsServicesInParallelWithinTheDeadline`: 3 services whose fake stop sleeps 300 ms, with `shutdownTimeout` 1 s. `shutdown()` returns in under 800 ms and all three are stopped.
  - `shutdownGivesUpAtTheDeadline`: the fake stop never returns, `shutdownTimeout` is 200 ms. `shutdown()` returns within 500 ms.
- [ ] **Step 2: Run** `./mvnw -pl core test -Dtest=OrchestratorTest`. Expected: FAIL (no `shutdown`).
- [ ] **Step 3: Implement.**
  - A `volatile boolean closed` makes `reconcile` and the health wait loop return early.
  - `shutdown()` sets `closed`, then calls `worker.shutdown()` and `worker.awaitTermination(remaining)`.
  - It then stops each container on a virtual thread with `runtime.stop(id, min(stopTimeout, remaining))` and joins them until the deadline.
  - `keepServices` still skips the stops.
  - `Platform.onStop` calls `shutdown()`.
- [ ] **Step 4: Run** the core tests. Expected: PASS.
- [ ] **Step 5: Document.** In getting-started (en and pt-BR), add `stop_grace_period: 30s` to the compose example and `--stop-timeout 30` to the `docker run` example, with one sentence on why: StackEmu stops your services before it exits.
- [ ] **Step 6: Run** `./mvnw verify` and `node tools/check-translations.mjs`. Expected: success.
- [ ] **Step 7: Commit** with `fix(core): stop services in parallel under one shutdown deadline`.

### Task 3: Problem translation SPI in core

**Files:**
- Move: `app/.../api/StackEmuProblem.java` → `core/src/main/java/io/github/erf88/stackemu/core/problem/StackEmuProblem.java`
- Create: `core/src/main/java/io/github/erf88/stackemu/core/problem/ProblemTranslator.java`
- Modify: `app/.../api/ProblemMapper.java`, and every import of `StackEmuProblem`
- Modify: `app/src/test/java/io/github/erf88/stackemu/ArchitectureTest.java`
- Test: `app/src/test/java/io/github/erf88/stackemu/app/api/ProblemMapperTest.java` (create if absent)

**Interfaces:**
- Produces: `StackEmuProblem(String kind, int status, String detail)` in core, unchanged otherwise.
- Produces: `interface ProblemTranslator { Optional<StackEmuProblem> translate(Throwable error); }`. Modules contribute CDI beans implementing it.

- [ ] **Step 1: Write the failing tests.**
  - `translatorAnswerBecomesProblemJson`: a test `@ApplicationScoped ProblemTranslator` maps `IllegalCallerException` to `new StackEmuProblem("teapot", 418, "short and stout")`. A test-only resource throws it. The response is 418, `application/problem+json`, with `type` `urn:stackemu:problem:teapot` and `detail` `short and stout`.
  - `untranslatedErrorsStay500`: the existing behavior holds.
- [ ] **Step 2: Run** `./mvnw -pl app test -Dtest=ProblemMapperTest`. Expected: FAIL.
- [ ] **Step 3: Implement.** Move the class. In `ProblemMapper.unexpected`, ask the injected `@All List<ProblemTranslator>` translators first; the first present answer wins.
- [ ] **Step 4: Extend ArchitectureTest.**
  - `..stackemu.core..` must not depend on `..stackemu.services..`.
  - `slices().matching("..stackemu.services.(*)..").should().notDependOnEachOther()`.
  - `..stackemu.services..` must not depend on `..stackemu.app..` or `..stackemu.runtime..`.
  - Classes in `..services.*.domain..` depend only on `java..` and `..services.*.domain..`.
  - Classes in `..services.*.application..` do not depend on `..adapter..`, `jakarta.ws.rs..` or `io.quarkus..`.
  - Give each rule `.allowEmptyShould(true)` until Task 4 lands.
- [ ] **Step 5: Run** `./mvnw verify -DskipUi`. Expected: success.
- [ ] **Step 6: Commit** with `refactor(core): let modules translate their errors to problem+json`.

### Task 4: `services/aws` module: descriptor, schema, connections, clients

**Files:**
- Create: `services/aws/pom.xml` (artifact `stackemu-service-aws`)
- Modify: the root `pom.xml` (module `services/aws` before `app`; AWS SDK BOM, `testcontainers` versions in properties) and `app/pom.xml` (depend on it)
- Create: `services/aws/src/main/java/io/github/erf88/stackemu/services/aws/application/AwsModule.java`
- Create: `services/aws/src/main/java/io/github/erf88/stackemu/services/aws/application/AwsClients.java`
- Create: `services/aws/src/main/java/io/github/erf88/stackemu/services/aws/adapter/rest/CurrentAws.java`
- Create: `services/aws/src/main/java/io/github/erf88/stackemu/services/aws/adapter/rest/AwsProblems.java`
- Create: `services/aws/src/main/resources/aws.schema.json`
- Create: the domain records from "Contracts"
- Create: `docs/adr/0008-aws-sdk-clients-built-at-runtime.md`
- Test: `services/aws/src/test/java/.../application/AwsModuleTest.java`, `.../adapter/rest/AwsProblemsTest.java`, `app/src/test/java/.../AwsApiTest.java`

**Interfaces:**
- Consumes: `Orchestrator.connection(String)` (Task 1), `ProblemTranslator` and `StackEmuProblem` (Task 3).
- Produces: `AwsModule implements ServiceModule` (`@ApplicationScoped`), `static final String ID = "aws"`, port name `aws`.
- Produces: `record AwsClients(S3Client s3, SqsClient sqs, SnsClient sns, DynamoDbClient dynamo) implements AutoCloseable`, with `static AwsClients connect(URI endpoint)`.
- Produces: `@ApplicationScoped CurrentAws`, whose `AwsClients clients()` throws `StackEmuProblem("service-not-ready", 409, "AWS is not ready yet; see its status on the overview")`. It caches one `AwsClients` per endpoint and closes the previous one when the endpoint changes.
- Produces: `@ApplicationScoped AwsProblems implements ProblemTranslator`.

- [ ] **Step 1: Write the failing tests.**
  - `AwsModuleTest.descriptorMatchesTheSpec`: id, color, image with digest, port `aws` 4566/4566, the env map from Global Constraints, data path `/data`, and `HttpCheck("aws", "/_ministack/health", 60s)`.
  - `AwsModuleTest.connectionsGiveEndpointRegionAndCredentials`: external `localhost:4567` gives exactly `aws.endpoint`=`http://localhost:4567`, `aws.region`=`us-east-1`, `aws.access-key-id`=`test`, `aws.secret-access-key`=`test`.
  - `AwsModuleTest.schemaAcceptsTheExampleAndRefusesMismatchedFifo`. It validates against the module schema with the networknt validator already used in core. The `services.aws` section of `examples/aws/stackemu.yaml` is valid; create that file now with the content shown in Task 17. `queues: [{name: orders, fifo: true}]` is invalid, and so are `{name: orders.fifo, fifo: false}` and a `partitionKey.type` of `X`.
  - `AwsProblemsTest`, with SDK exceptions built through their builders:
    - `NoSuchBucket`, `NoSuchKey`, `AWS.SimpleQueueService.NonExistentQueue`, `QueueDoesNotExist`, `ResourceNotFoundException`, `NotFound` and any status 404 give `not-found` 404;
    - `BucketAlreadyOwnedByYou`, `BucketAlreadyExists`, `BucketNotEmpty`, `QueueAlreadyExists` and `ResourceInUseException` give `conflict` 409;
    - `ValidationException`, `InvalidParameterValue`, `InvalidAttributeValue` and `MissingParameter` give `invalid-request` 400;
    - any other `AwsServiceException` gives `service-error` 502 with the SDK's error message;
    - `SdkClientException` gives `service-unreachable` 503;
    - a non-SDK error gives empty.
  - `AwsApiTest.apiAnswersServiceNotReadyWhenAwsIsNotRunning` (`@QuarkusTest`, no Docker): `GET /api/v1/services/aws/s3/buckets` answers 409, `application/problem+json`, `urn:stackemu:problem:service-not-ready`. Add a placeholder `S3Resource` with this one GET so the route exists; Task 7 fills it.
- [ ] **Step 2: Run** `./mvnw -pl services/aws,app -am test`. Expected: FAIL (classes missing).
- [ ] **Step 3: Implement.**
  - **The module POM:** `stackemu-core`, `quarkus-arc`, `quarkus-rest-jackson`, `software.amazon.awssdk:{s3,sqs,sns,dynamodb,url-connection-client}`, excluding `apache-client` and `netty-nio-client`. Add `io.smallrye:jandex-maven-plugin` so Quarkus indexes the module's beans and resources.
  - **`AwsClients.connect`:** builds each client with `endpointOverride`, `Region.US_EAST_1`, `StaticCredentialsProvider` with `test`/`test`, `UrlConnectionHttpClient`, and S3 `forcePathStyle(true)`.
  - **`AwsModule.configSchema()`:** reads `aws.schema.json`. It is `additionalProperties: false`, with `description` and `x-description-pt-BR` on every property. Name patterns:
    - bucket `^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$`;
    - queue `^[A-Za-z0-9_-]{1,75}(\.fifo)?$`;
    - topic `^[A-Za-z0-9_-]{1,251}(\.fifo)?$`;
    - table `^[A-Za-z0-9_.-]{3,255}$`.

    Key `type` is one of `S`, `N`, `B`. An `if`/`then` pair makes `fifo: true` require the `.fifo` suffix, and the suffix require `fifo` to be absent or true.
  - **`AwsModule.provisioner()`:** returns a no-op `ProvisionReport` until Task 5.
- [ ] **Step 4: Remove** the `.allowEmptyShould(true)` calls from Task 3's rules.
- [ ] **Step 5: Write ADR 0008.** Context: the endpoint is known only at runtime, and the quarkus-amazon-* extensions configure clients from static config at startup. Decision: the plain AWS SDK v2 with `url-connection-client`, with clients built per endpoint; SDK types are the application layer's port vocabulary. Consequences: no native-image metadata (the image runs on the JVM); a module that needs a cross-cutting client writes its own builder. This amends spec §10's "via quarkus-amazon-*".
- [ ] **Step 6: Regenerate.** Run `./mvnw test -DupdateSnapshots=true` (`schema/stackemu-v1.json`, `openapi/openapi.json`, the tables in `docs/*/configuration.md`) and `cd ui && npm run gen:api`.
- [ ] **Step 7: Run** `./mvnw verify`. Expected: BUILD SUCCESS, including ArchitectureTest with the AWS slices.
- [ ] **Step 8: Commit** with `feat(aws): add the AWS service module on MiniStack`.

### Task 5: Declared resources provisioner

**Files:**
- Create: `services/aws/src/main/java/.../application/AwsProvisioner.java`
- Modify: `AwsModule.java` (return it)
- Test: `services/aws/src/test/java/.../application/AwsProvisionerIT.java`, `services/aws/src/test/java/.../MiniStack.java` (shared Testcontainers fixture)

**Interfaces:**
- Consumes: `AwsClients.connect(URI)` and `AwsSettings` (Task 4).
- Produces: `AwsProvisioner implements Provisioner`. Its `provision(connection, settings)` reads `settings` with `objectMapper.treeToValue(settings, AwsSettings.class)` (unknown properties ignored), uses `connection.internal().get("aws")`, and returns `ProvisionReport`.
  - Created and existing entries are the resource names.
  - A failed entry reads `"<resource>: <reason>"`.
  - A subscription is named `<topic>→<queue>`.
- Produces (test fixture): `MiniStack.start()` returns a started `GenericContainer` with the image from Global Constraints and port 4566, waiting on `/_ministack/health`. `MiniStack.endpoint()` returns the `URI`. Every IT uses `@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")` and one container per test class.

The provisioner creates resources in this order: buckets, queues, topics and their subscriptions, tables.
- A queue or topic name ending `.fifo` gets `FifoQueue`/`FifoTopic` set to `true`.
- A subscription finds the queue ARN with `GetQueueAttributes(QueueArn)` and skips if `listSubscriptionsByTopic` already has that endpoint. Otherwise it subscribes with protocol `sqs` and `RawMessageDelivery=false`.
- Tables use `PAY_PER_REQUEST`.

Ruling, recorded here: failures are reported per resource and nothing is rolled back. Spec §6.2 (a resource failure doesn't take the service down) prevails over §14's "desfazer em caso de falha", because declared resources are wanted state that the next reload retries.

- [ ] **Step 1: Write the failing ITs.**
  - `createsEveryDeclaredResource`: the example settings give `created` all of `uploads`, `orders.fifo`, `events`, `notifications`, `notifications→events`, `customers`. The SDK then finds each resource; `orders.fifo` has `FifoQueue=true`, and `customers` has the declared partition and sort keys.
  - `secondRunReportsEverythingExistingAndDuplicatesNothing`: the second run gives `existing` all of them, an empty `created`, and still exactly one subscription.
  - `subscriptionToMissingQueueFailsOnlyThatResource`: a topic `alerts` subscribing to `ghost`. `failed` is `["alerts→ghost: queue ghost does not exist"]`, and the other resources are created.
- [ ] **Step 2: Run** `STACKEMU_DOCKER_TESTS=true ./mvnw -pl services/aws verify -Dit.test=AwsProvisionerIT` inside WSL. Expected: FAIL.
- [ ] **Step 3: Implement** `AwsProvisioner`. Each resource runs in its own try/catch; the reason is `AwsServiceException.awsErrorDetails().errorMessage()`, or the message.
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(aws): provision declared buckets, queues, topics and tables`.

### Task 6: DynamoDB tagged JSON

**Files:**
- Create: `services/aws/src/main/java/.../application/ItemJson.java`
- Test: `services/aws/src/test/java/.../application/ItemJsonTest.java`

**Interfaces:**
- Produces: `final class ItemJson` with:
  - `static Map<String, AttributeValue> toItem(JsonNode item, KeyAttribute pk, KeyAttribute sk)`
  - `static Map<String, AttributeValue> toKey(JsonNode key, KeyAttribute pk, KeyAttribute sk)`
  - `static ObjectNode toJson(Map<String, AttributeValue> item)`

  Validation errors throw `StackEmuProblem("invalid-request", 400, <message>)`. Parse incoming bodies with a mapper that has `USE_BIG_DECIMAL_FOR_FLOATS` and `USE_BIG_INTEGER_FOR_INTS` on, and `JsonNodeFeature.STRIP_TRAILING_BIGDECIMAL_ZEROES` off. Expose it as `ItemJson.MAPPER`.

Mapping:
- string → `S`, number → `N` (its text), boolean → `BOOL`, null → `NUL`, array → `L`, object → `M`;
- a single-key object is a tag: `{"$binary": base64}` → `B`, `{"$stringSet": [strings]}` → `SS`, `{"$numberSet": [numbers or numeric strings]}` → `NS`, `{"$binarySet": [base64]}` → `BS`.

`toJson` is the inverse; `N` becomes a JSON number via `BigDecimal`.

- [ ] **Step 1: Write the failing tests** (one per row):
  - `roundTripsEveryType`: an item with every type and every tag gives back an equal JSON tree.
  - `keepsNumberDigits`: `12345678901234567890.123` → `N` `"12345678901234567890.123"`; `19.90` → `"19.90"`.
  - `refusesEmptySet`: `{"$stringSet": []}` → 400 `"tags: $stringSet must not be empty"`.
  - `refusesWrongTagValue`: `{"$numberSet": ["x"]}` → 400 naming the attribute.
  - `refusesBadBase64`: `{"$binary": "%%"}` → 400.
  - `itemMustBeAnObject`: `[]` → 400 `"an item must be a JSON object"`.
  - `missingPartitionKey`: 400 `"the item has no partition key id"`.
  - `wrongKeyType`: pk `id` is `N`, the value is a string → 400 `"id must be a number (N)"`.
  - `emptyStringKey`: 400 `"id must not be empty"`.
  - `tooLarge`: an item whose JSON is over 400 KB → 400 `"an item must be at most 400 KB"`.
  - `keyHasOnlyKeyAttributes`: `toKey` with extra attributes → 400.
- [ ] **Step 2: Run** `./mvnw -pl services/aws test -Dtest=ItemJsonTest`. Expected: FAIL.
- [ ] **Step 3: Implement** `ItemJson`.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(aws): convert DynamoDB items to and from tagged JSON`.

### Task 7: S3 operations and REST

**Files:**
- Create: `services/aws/src/main/java/.../application/S3Operations.java`
- Create: `services/aws/src/main/java/.../adapter/rest/S3Resource.java` (replacing the placeholder)
- Modify: `app/src/main/resources/application.properties` (`quarkus.http.limits.max-body-size=64M`)
- Test: `services/aws/src/test/java/.../application/S3OperationsIT.java`, `.../adapter/rest/S3ResourceTest.java`

**Interfaces:**
- Consumes: `CurrentAws.clients()` and the domain records.
- Produces: `S3Operations(S3Client s3)` with:
  - `List<Bucket> buckets()`, `Bucket createBucket(String)`, `void deleteBucket(String)`;
  - `ObjectListing list(String bucket, String prefix, String token)`;
  - `void put(String bucket, String key, String contentType, long length, InputStream body)`;
  - `ObjectDetails details(String bucket, String key)`;
  - `ResponseInputStream<GetObjectResponse> open(String bucket, String key)`;
  - `void delete(String bucket, String key)`.
- Produces: `static Response S3Resource.contentResponse(ResponseInputStream<GetObjectResponse> object, String key, boolean download)`.

- [ ] **Step 1: Write the failing tests.**
  - IT `bucketLifecycle`: create, list contains it, delete, gone. Deleting a non-empty bucket throws `S3Exception` with code `BucketNotEmpty`.
  - IT `listsByPrefixWithFolders`: keys `a.txt`, `docs/b.txt`, `docs/c/d.txt`. Prefix `""` gives prefixes `[docs/]` and objects `[a.txt]`; prefix `docs/` gives `[docs/c/]` and `[docs/b.txt]`.
  - IT `keysWithSpecialCharactersRoundTrip`: the key `reports/2026 Q4 ünï+%?#.txt` can be put, listed, read with `details`, opened (bytes equal) and deleted.
  - IT `detailsCarryContentTypeAndUserMetadata`.
  - Unit `contentResponseIsSandboxed`: headers `Content-Security-Policy: sandbox`, `X-Content-Type-Options: nosniff`, and the object's `Content-Type`. With `download=true` the response adds `Content-Disposition: attachment; filename*=UTF-8''<encoded last path segment>`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `list` uses `listObjectsV2` with delimiter `/` and `maxKeys(200)`.
  - The resource takes `key` as a `@QueryParam` and streams the upload's `InputStream` with the request's `Content-Length`.
  - `POST` answers `201` with a `Location` header.
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types (as in Task 4, Step 6). **Commit** with `feat(aws): browse, upload, download and delete S3 objects`.

### Task 8: SQS operations and REST

**Files:**
- Create: `.../application/SqsOperations.java`, `.../adapter/rest/SqsResource.java`
- Test: `.../application/SqsOperationsIT.java`

**Interfaces:**
- Produces: `SqsOperations(SqsClient sqs)` with:
  - `List<Queue> queues()`, `Queue queue(String name)`;
  - `Queue create(String name, Map<String,String> attributes)`, `Queue configure(String name, Map<String,String> attributes)`;
  - `void purge(String name)`, `void delete(String name)`;
  - `String send(String name, OutgoingMessage message)`;
  - `List<Message> receive(String name, int max, int visibilityTimeout)`;
  - `void deleteMessage(String name, String receiptHandle)`.
- `Queue` comes from `GetQueueAttributes(All)`: `ApproximateNumberOfMessages`, `…NotVisible` and `…Delayed`, plus `RedrivePolicy` parsed into `DeadLetterTarget` (the queue name is the last ARN segment).
- `configure` accepts only these keys, and any other gives 400 `"<key> cannot be changed here"`: `VisibilityTimeout`, `MessageRetentionPeriod`, `DelaySeconds`, `ReceiveMessageWaitTimeSeconds`, `MaximumMessageSize`, `RedrivePolicy`, `ContentBasedDeduplication`.
- `send` to a FIFO queue without `groupId` → 400 `"FIFO queues need a message group id"`.
- `receive` validates `max` in 1–10 and `visibilityTimeout` in 0–43200 (400 otherwise). It asks for `messageAttributeNames("All")` and `messageSystemAttributeNames(All)`.

- [ ] **Step 1: Write the failing ITs.**
  - `createConfigurePurgeDelete`.
  - `sendAndReceiveKeepUtf8AndAttributes`: the body `Olá 🚀` with String, Number and Binary attributes round-trips.
  - `fifoNeedsGroupIdAndKeepsOrder`.
  - `peekLeavesMessagesVisible`: receiving with `visibilityTimeout` 0 twice returns the same message.
  - `deleteMessageRemovesIt`.
  - `deadLetterTargetIsVisible`: with `RedrivePolicy` pointing at `orders-dlq` and `maxReceiveCount` 3, `queue("orders").deadLetter()` is `("orders-dlq", 3)`.
  - `configureRefusesUnknownAttribute`.
- [ ] **Step 2: Run** the ITs. Expected: FAIL.
- [ ] **Step 3: Implement** `SqsOperations`, and `SqsResource` with the routes from the contract.
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types. **Commit** with `feat(aws): manage SQS queues and messages`.

### Task 9: SNS operations and REST

**Files:**
- Create: `.../application/SnsOperations.java`, `.../adapter/rest/SnsResource.java`
- Test: `.../application/SnsOperationsIT.java`

**Interfaces:**
- Produces: `SnsOperations(SnsClient sns, SqsClient sqs)` with:
  - `List<Topic> topics()`, `Topic create(String name)`, `void delete(String name)`;
  - `List<Subscription> subscriptions(String topic)`, `Subscription subscribeQueue(String topic, String queue)`, `void unsubscribe(String arn)`;
  - `String publish(String topic, Publication publication)`.
- A topic is found by listing topics and matching the ARN suffix `:<name>`; otherwise `not-found`.
- `publish` with `structured=true` requires a JSON object with a string `default` (otherwise 400 `"a structured message needs a \"default\" text"`) and uses `messageStructure("json")`. A FIFO topic without `groupId` gives 400.

- [ ] **Step 1: Write the failing ITs.**
  - `topicLifecycle`.
  - `subscribeQueueIsIdempotent`.
  - `publishedTextArrivesInSubscribedQueue`: the SQS body's `Message` field equals the text.
  - `structuredPublishUsesDefault`.
  - `structuredWithoutDefaultIsRefused`.
- [ ] **Step 2: Run** the ITs. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types. **Commit** with `feat(aws): manage SNS topics, queue subscriptions and publishing`.

### Task 10: DynamoDB operations and REST

**Files:**
- Create: `.../application/DynamoOperations.java`, `.../application/ItemPage.java`, `.../adapter/rest/DynamoResource.java`
- Test: `.../application/DynamoOperationsIT.java`

**Interfaces:**
- Consumes: `ItemJson` (Task 6).
- Produces: `record ItemPage(List<ObjectNode> items, String cursor /* nullable */)`.
- Produces: `DynamoOperations(DynamoDbClient dynamo)` with:
  - `List<Table> tables()`, `Table table(String)`;
  - `Table create(String name, KeyAttribute pk, KeyAttribute sk)`, `void delete(String)`;
  - `ItemPage scan(String table, int limit, String cursor)`;
  - `void put(String table, JsonNode item)`;
  - `void deleteItem(String table, JsonNode key)`.
- The cursor is the base64url (no padding) of `ItemJson.toJson(lastEvaluatedKey)`; a bad cursor gives 400 `"invalid cursor"`.

- [ ] **Step 1: Write the failing ITs.**
  - `tableLifecycle`.
  - `scanPagesWithCursor`: 120 items at limit 50 give pages of 50, 50 and 20; the last cursor is null.
  - `putReplacesAndDeleteRemoves`.
  - `putRefusesItemWithoutKey` (a `StackEmuProblem` with status 400).
  - `numbersAndSetsSurviveTheTable`: an item with `12345678901234567890.123` and a `$numberSet` reads back equal.
- [ ] **Step 2: Run** the ITs. Expected: FAIL.
- [ ] **Step 3: Implement.** `scan` resolves the table's key schema with `describeTable`, which `put` and `deleteItem` also use.
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types. **Commit** with `feat(aws): browse and edit DynamoDB items as tagged JSON`.

### Task 11: Shared UI components for resource pages

**Files:**
- Add via shadcn CLI: `dialog`, `input`, `label`, `table`, `tabs`, `select`, `checkbox`, `textarea`, `skeleton` into `ui/src/components/ui/`
- Add deps: `@uiw/react-codemirror`, `@codemirror/lang-json`, `@codemirror/lang-xml`
- Create: `ui/src/components/resource/ResourceList.tsx`, `ResourceHeader.tsx`, `MetricCard.tsx`
- Create: `ui/src/components/dialog/ConfirmDialog.tsx`
- Create: `ui/src/components/payload/PayloadViewer.tsx`, `PayloadEditor.tsx`, `payload-format.ts`
- Each component gets `*.stories.tsx`, plus `*.test.tsx` where a behavior is listed below.

**Interfaces:**
- Produces `ResourceList`:
  ```ts
  ResourceList(props: {
    groups: { id: string; label: string; items: { id: string; label: string; to: string; badge?: ReactNode }[]; onCreate?: () => void }[];
    filterLabel: string;
    loading?: boolean;
    error?: ReactNode;
  })
  ```
  It has a filter box, group headings with counts, and `aria-current="page"` on the active item (matched through `useMatchRoute`).
- Produces `ResourceHeader(props: { breadcrumb: { label: string; to?: string }[]; title: string; status?: ReactNode; actions?: ReactNode })`.
- Produces `MetricCard(props: { label: string; value: number | string; hint?: string })`. The sparkline waits for M2 (ruling: no time series exists in M1).
- Produces `ConfirmDialog`:
  ```ts
  ConfirmDialog(props: {
    title: string; description: ReactNode; confirmLabel: string;
    typeToConfirm?: string;
    onConfirm: () => Promise<unknown> | void;
    trigger: ReactNode;
  })
  ```
  It is destructive-styled, and when `typeToConfirm` is set the confirm button stays disabled until the typed text equals it.
- Produces `PayloadViewer(props: { value: string; language?: 'json' | 'xml' | 'text' })`, which is read-only and pretty-prints JSON when it is valid.
- Produces `PayloadEditor(props: { value: string; onChange: (v: string) => void; language: 'json' | 'xml' | 'text'; label: string })`, with a "Format" button and an inline validity message for JSON.
- Produces `formatPayload(value: string, language): { ok: true; value: string } | { ok: false; error: string }` in `payload-format.ts`.

- [ ] **Step 1: Write the failing tests.**
  - `ResourceList.test.tsx`: the filter narrows items case-insensitively; group counts reflect the filter; the active item has `aria-current`.
  - `ConfirmDialog.test.tsx`: with `typeToConfirm="uploads"` the button is disabled until `uploads` is typed; `onConfirm` is called once; Escape closes it without calling.
  - `payload-format.test.ts`: valid JSON is re-indented with 2 spaces; invalid JSON returns `ok: false` with the parser message; `text` is returned unchanged.
- [ ] **Step 2: Run** `cd ui && npm test -- --run src/components`. Expected: FAIL.
- [ ] **Step 3: Implement** the components on the shadcn primitives and the existing tokens. Every string comes from props (callers translate).
- [ ] **Step 4: Run** `npm test -- --run` and `npm run test:stories`. Expected: PASS, with no a11y violations.
- [ ] **Step 5: Commit** with `feat(ui): add resource list, header, metric card, confirm dialog and payload editor`.

### Task 12: Service manifest, rail entries and the AWS layout

**Files:**
- Create: `ui/src/services/manifest.ts`
- Create: `ui/src/services/aws/AwsMark.tsx` (own mark), and modify `ui/src/brand/services.ts` and `ui/src/brand/README.md`
- Create: `ui/src/services/aws/api.ts` (query keys and hooks), `ui/src/services/aws/AwsLayout.tsx`, `ui/src/services/aws/mocks.ts` (MSW handlers and fixtures)
- Create: `ui/src/routes/services.aws.tsx` (layout) and `ui/src/routes/services.aws.index.tsx`
- Modify: `ui/src/components/shell/ServiceRail.tsx`, `ui/src/routes/__root.tsx`, `ui/src/i18n/en.json`, `ui/src/i18n/pt-BR.json`
- Test: `ui/src/services/aws/AwsLayout.test.tsx`, `ui/src/components/shell/ServiceRail.test.tsx`

**Interfaces:**
- Produces: `type ServiceManifest = { path: string }` and `serviceManifest: Record<string, ServiceManifest>` with `aws: { path: '/services/aws' }`.
- Produces: `serviceBrands.aws`, with label `AWS`, color `#ea580c` in light and dark, and source `StackEmu (own mark)`.
- Produces, in `api.ts`:
  - `awsKeys`, with `buckets`, `objects(bucket, prefix)`, `queues`, `queue(name)`, `topics`, `subscriptions(topic)`, `tables`, `items(table)`;
  - the hooks `useBuckets()`, `useQueues()`, `useTopics()` and `useTables()` over the generated `api` client;
  - `toProblem(error)`, which returns the problem `detail` text.
- Produces: `awsHandlers` (MSW) and the `awsFixtures` used by Tasks 13–16.

- [ ] **Step 1: Write the failing tests.**
  - `ServiceRail.test.tsx` › `shows a link for each running service that has a console`: platform services `aws` (`ready`) and `ghost` (no manifest) give exactly one service link, `AWS`, to `/services/aws`, with its status.
  - `AwsLayout.test.tsx` › `lists buckets, queues, topics and tables with counts`.
  - `AwsLayout.test.tsx` › `AwsLayout shows the not-ready state`: with MSW answering 409 `service-not-ready`, an `ErrorState` shows the detail and a link to the overview.
  - `AwsLayout.test.tsx` › `filter narrows every group`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The rail maps the platform's services through `serviceManifest` and `brandFor`.
  - The layout is `ResourceList` (groups `s3`, `sqs`, `sns`, `dynamodb`, each with `onCreate`) next to an `<Outlet/>`.
  - The index route shows `EmptyState` "Choose a resource".
  - Remove the M0 note in `__root.tsx`.
  - Add the `aws.*` keys in both locales.
- [ ] **Step 4: Run** `npm test -- --run`, `npm run test:stories` and `npm run check`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): register AWS in the rail with its resource list`.

### Task 13: S3 pages

**Files:**
- Create: `ui/src/services/aws/s3/BucketPage.tsx`, `ObjectPanel.tsx`, `CreateBucketDialog.tsx`
- Create: `ui/src/routes/services.aws.s3.$bucket.tsx` (search params `prefix?: string`, `key?: string`)
- Test: `ui/src/services/aws/s3/BucketPage.test.tsx`

**Interfaces:**
- Consumes: Task 11 components; `awsKeys`, `toProblem` and `awsHandlers` (Task 12).

Behaviour:
- The breadcrumb follows the prefix segments. Folders come first, then objects (name, size, modified). "Load more" follows `nextToken`.
- Upload uses a file input or drop, and is a `fetch` `PUT` with the file as the body and its type.
- Selecting an object opens `ObjectPanel`, which has metadata, Download (`content?download=true` as an `<a download>`), and Delete (`ConfirmDialog`).
- The preview is text or JSON in `PayloadViewer` when the content type is `text/*` or `application/json`, or the key ends in `.json`, `.txt`, `.md`, `.csv`, `.xml`, `.yaml`, `.yml` or `.log`, and the size is ≤ 1 MiB.
- The preview is an `<img>` for `image/png`, `jpeg`, `gif`, `webp` and `svg+xml`. Otherwise it shows "No preview".
- Delete bucket uses `ConfirmDialog` with `typeToConfirm` set to the bucket name; a `conflict` shows "Empty the bucket first".

- [ ] **Step 1: Write the failing tests.**
  - `navigatesIntoFolders`.
  - `uploadsAFileIntoTheCurrentPrefix`: MSW records a PUT with `key=docs/new.txt`.
  - `previewsJsonPretty`.
  - `showsNoPreviewForBinary`.
  - `deleteBucketNeedsItsName`.
  - `bucketNotEmptyExplainsWhy`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** After a mutation, invalidate the matching `awsKeys`.
- [ ] **Step 4: Run** the UI tests and stories. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): browse, preview, upload and delete S3 objects`.

### Task 14: SQS pages

**Files:**
- Create: `ui/src/services/aws/sqs/QueuePage.tsx`, `SendMessageForm.tsx`, `MessageList.tsx`, `CreateQueueDialog.tsx`, `QueueSettingsForm.tsx`
- Create: `ui/src/routes/services.aws.sqs.$queue.tsx`
- Test: `ui/src/services/aws/sqs/QueuePage.test.tsx`

Behaviour:
- `MetricCard`s show Messages, In flight and Delayed, refreshing every 5 s (`refetchInterval: 5000`). A "Dead-letter queue" card links to the DLQ when it is set.
- The tabs are:
  - Messages: Peek (`visibilityTimeout` 0) and Receive (`visibilityTimeout` 30), max 1–10. A list with body in `PayloadViewer`, attributes, and a per-message Delete.
  - Send: `PayloadEditor`, attributes rows (name, type, value), and for FIFO queues the group id (required) and dedup id.
  - Settings: the editable attributes from Task 8.
- Purge and Delete use `ConfirmDialog`; Delete types the name.

- [ ] **Step 1: Write the failing tests.**
  - `showsCountsAndDeadLetterLink`.
  - `peekSendsVisibilityTimeoutZero`.
  - `fifoSendRequiresGroupId` (the button is disabled with a message).
  - `deletesAReceivedMessage`.
  - `settingsSavesOnlyChangedAttributes`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI tests and stories. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): inspect SQS queues and send, peek, receive and delete messages`.

### Task 15: SNS pages

**Files:**
- Create: `ui/src/services/aws/sns/TopicPage.tsx`, `PublishForm.tsx`, `SubscribeQueueDialog.tsx`, `CreateTopicDialog.tsx`
- Create: `ui/src/routes/services.aws.sns.$topic.tsx`
- Test: `ui/src/services/aws/sns/TopicPage.test.tsx`

Behaviour:
- A subscriptions table (protocol, endpoint, Unsubscribe with `ConfirmDialog`). "Subscribe a queue" selects from `useQueues()`.
- Publish has a subject, a `structured` checkbox that switches the editor to JSON with `{"default": ""}` as a template, attributes, and group and dedup ids for FIFO.

- [ ] **Step 1: Write the failing tests.**
  - `listsSubscriptions`.
  - `subscribesASelectedQueue`.
  - `structuredPublishSendsJsonFlag`.
  - `showsTheServerErrorWhenDefaultIsMissing`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI tests and stories. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): manage SNS topics, subscriptions and publishing`.

### Task 16: DynamoDB pages

**Files:**
- Create: `ui/src/services/aws/dynamodb/TablePage.tsx`, `ItemEditorDialog.tsx`, `CreateTableDialog.tsx`
- Create: `ui/src/routes/services.aws.dynamodb.$table.tsx`
- Test: `ui/src/services/aws/dynamodb/TablePage.test.tsx`

Behaviour:
- The header shows the key schema and the item count.
- The items table shows the key columns, then a compact JSON of the rest. "Load more" follows `cursor`.
- New and Edit open `ItemEditorDialog`, a `PayloadEditor` (JSON) with a short help line on the tags `$binary`, `$stringSet`, `$numberSet` and `$binarySet`. When the edited key differs from the original it warns "Saving with a new key creates another item; the original stays".
- Delete item and Delete table use `ConfirmDialog`; the table one types the name.

- [ ] **Step 1: Write the failing tests.**
  - `pagesWithLoadMore`.
  - `savesEditedItem` (MSW receives the exact JSON text).
  - `warnsWhenKeyChanges`.
  - `showsValidationErrorFromServer` (a 400 detail is shown inside the dialog, which stays open).
  - `createsTableWithSortKey`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI tests and stories. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): browse and edit DynamoDB items`.

### Task 17: Example, docs and end-to-end tests

**Files:**
- Create: `examples/aws/stackemu.yaml` (finalize the Task 4 version) and `e2e/fixtures/aws/stackemu.yaml` (the same content)
- Create: `e2e/tests/aws.spec.ts`
- Create: `docs/en/services/aws.md`, `docs/pt-BR/services/aws.md`
- Modify:
  - `docs/en/getting-started.md` and `docs/pt-BR/getting-started.md` (the example now uses a valid `services: aws:`);
  - `README.md` and `README.pt-BR.md` (AWS row: "available");
  - `CONTRIBUTING.md` and `CONTRIBUTING.pt-BR.md` (the "Adding a service" worked example points at `services/aws`; replace "M1 (AWS) will add a worked example here");
  - `e2e/stacks.ts` (if fixtures are registered there).

Example content:
```yaml
version: 1
project: shop
services:
  aws:
    s3: { buckets: [uploads] }
    sqs: { queues: [{ name: orders.fifo, fifo: true }, { name: events }] }
    sns: { topics: [{ name: notifications, subscriptions: [{ queue: events }] }] }
    dynamodb:
      tables:
        - { name: customers, partitionKey: { name: id, type: S }, sortKey: { name: createdAt, type: N } }
```

- [ ] **Step 1: Write the e2e tests** against the built image with the `aws` fixture.
  - `declared resources appear in the AWS console`: `uploads`, `orders.fifo`, `events`, `notifications` and `customers` are listed. The overview shows AWS `ready`, and its connection block has `aws.endpoint`.
  - `S3: upload, preview, download and delete a file with an awkward name`: `reports/2026 Q4 ünï+%.json`. The JSON preview is shown; the download's `Content-Disposition` is an attachment; after deletion it is gone.
  - `SNS to SQS: a published message arrives in the subscribed queue` (peek on `events`).
  - `SQS FIFO: send needs a group id, then receive and delete`.
  - `DynamoDB: create, edit and delete an item with a string set`.
  - `removing aws from stackemu.yaml removes it from the rail after reload` (edit the fixture copy, then click Reload).
- [ ] **Step 2: Run** `E2E_DOCKER="wsl.exe -e docker" E2E_FIXTURES_HOST_DIR=/mnt/c/Users/erf_3/Documents/Projetos/stackemu-platform/e2e/fixtures ./mvnw verify -Pe2e`. Expected: every e2e test PASSES. If any fail, debug them before you continue.
- [ ] **Step 3: Write `services/aws.md`** in en and pt-BR, covering:
  - what is supported per service (spec §7 AWS);
  - the yaml section with the example;
  - the connection keys with SDK snippets for Java (Spring Cloud AWS properties) and the AWS CLI (`--endpoint-url`);
  - the DynamoDB tag format.

  Known limitations:
  - peeking increments `ApproximateReceiveCount` and can send a message to its DLQ;
  - there are no S3 versions or presigned links;
  - uploads are capped at 64 MB.
- [ ] **Step 4: Run** `node tools/check-translations.mjs` and `./mvnw verify`. Expected: success.
- [ ] **Step 5: Commit** with `docs(aws): document the AWS module and cover it end to end`.

---

## Out of scope (cut on purpose)

S3 object versions and presigned share links. The prototype's operations inventory and JDBC store, and its raster preview worker. TanStack Table and Virtual, and `LiveTable` (they arrive with Kafka in M2). The `MetricCard` sparkline. The command palette (it is not part of M1 in spec §13). External-mode services.
