# StackEmu M2 (Kafka) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the first live service, Kafka in KRaft mode: topics, live and historical message browsing over SSE, producing, and consumer groups with lag and offset reset.

**Architecture:** A new Maven module `services/kafka` implements `ServiceModule`, following `services/aws` layer for layer. Its application layer drives `kafka-clients` directly (`Admin`, `Producer`, `Consumer`, which are its port vocabulary). A `MessageTail` reads a topic with `assign`, without a consumer group, and hands out paced batches. The REST adapter turns it into a Server-Sent Events stream. Core gains two small contract additions that any service which advertises its own address needs: a network port per named port, and a host-port placeholder in the container env. The UI adds `LiveTable` (TanStack Virtual), a sparkline in `MetricCard`, and a shared service layout extracted from the AWS one.

**Tech Stack:** Java 25, Quarkus 3.40.1, `org.apache.kafka:kafka-clients` 4.2.1 (managed by the Quarkus BOM), Testcontainers `org.testcontainers:kafka` 2.0.5, ArchUnit. React 19, TanStack Router/Query/Virtual, shadcn/ui, CodeMirror 6, MSW, Storybook, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` (§5.2–5.3, §6.2–6.5, §7 Kafka, §8.4–8.7, §9 screen 2, §10, §11, §13 M2)

## Global Constraints

- Image `apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0` (multi-arch index). It runs as `appuser`; `/var/lib/kafka/data` belongs to `appuser`, so a named volume mounted there is writable.
- Port `kafka`: container 9092, default host 9092, network port 19092. Controller port 9093 is never published.
- Kafka env (the image ignores its own `server.properties` as soon as any `KAFKA_` variable is set, so all of these are needed):
  - `CLUSTER_ID=5L6g3nShT-eMCtK--X86sw` (the image's own default, a valid 16-byte base64url id; fixed so a persisted volume keeps working);
  - `KAFKA_NODE_ID=1`, `KAFKA_PROCESS_ROLES=broker,controller`, `KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093`;
  - `KAFKA_LISTENERS=INTERNAL://:19092,EXTERNAL://:9092,CONTROLLER://:9093`;
  - `KAFKA_ADVERTISED_LISTENERS=INTERNAL://kafka:19092,EXTERNAL://localhost:{hostPort:kafka}`;
  - `KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=INTERNAL:PLAINTEXT,EXTERNAL:PLAINTEXT,CONTROLLER:PLAINTEXT`;
  - `KAFKA_INTER_BROKER_LISTENER_NAME=INTERNAL`, `KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER`;
  - `KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1`, `KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1`, `KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1`, `KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0`;
  - `KAFKA_LOG_DIRS=/var/lib/kafka/data`.
- Data path `/var/lib/kafka/data`. Health `TcpCheck("kafka", 60s)`.
- Service id `kafka`, display name `Kafka`, descriptor color `#7c3aed`. Brand color light `#7c3aed`, dark `#a78bfa` (spec §8.3: lighter in dark mode). Mark: Simple Icons `apachekafka`, CC0-1.0.
- Connection key `kafka.bootstrap-servers`, label `Bootstrap servers`, value `localhost:<host port>`.
- Module REST lives in the module, under `/api/v1/services/kafka/…`. Module UI lives in `ui/src/services/kafka/`; route files in `ui/src/routes/` only import from it.
- Package root `io.github.erf88.stackemu.services.kafka`, layers `domain`, `application`, `adapter.rest`. `application` stays free of `jakarta.ws.rs`, `io.quarkus` and Mutiny; the SSE stream is built in the adapter.
- Reading never touches the application's state: the message browser uses `assign` with no `group.id` and `enable.auto.commit=false` (spec §6.5).
- Live volume: a stream sends at most 50 messages per batch and at most one batch per 250 ms (200 messages a second). In live mode it keeps at most 1,000 pending messages, drops the oldest beyond that and counts them as `omitted`. The UI keeps at most 1,000 rows (spec §6.5).
- Topic names match `^[a-zA-Z0-9._-]{1,249}$` and are not `.` or `..`. Replication factor is always 1.
- Every visible UI string goes through i18n in `en.json` and `pt-BR.json`, under a top-level `kafka` key; docs ship in en and pt-BR.
- Every new component has a Storybook story with empty, loading, error and many-items states where they apply, and passes the a11y addon.
- Conventional Commits, and **no attribution trailers** in commit messages.
- Tests that need Docker run only with `STACKEMU_DOCKER_TESTS=true`. They run inside WSL; the Docker daemon is never exposed on TCP.
- Lean code: use `kafka-clients`, Quarkus and TanStack APIs directly. No wrapper interfaces around the Kafka clients.

## Review Focus

1. **The browser leaves a live topic** (closes the tab, changes page, loses the network). Its consumer must be closed within a second, so no consumer, thread or connection is left behind. Pinned in Task 5 (`cancellingTheStreamClosesTheTail`).
2. **Keys, values and header values that are not UTF-8, and tombstones (null value).** They must reach the console as base64 with a flag, or as null, and never break the stream or the JSON. Pinned in Task 5 (`binaryAndNullContentSurvive`).
3. **Resetting the offsets of a group that still has members.** Kafka refuses; the console must answer 409 `conflict` with "Stop the group's consumers before resetting its offsets", and the UI must say so before the user tries. Pinned in Task 6 (`resetRefusedWhileTheGroupHasMembers`) and Task 11 (`resetIsDisabledWhileTheGroupHasMembers`).
4. **Kafka on a non-default host port** (`port: 29092` in stackemu.yaml). An application on the host must be able to produce and consume through `localhost:29092`, which needs the advertised listener to carry the host port. Pinned in Task 1 (`envPlaceholderTakesTheBoundHostPort`) and in the e2e fixture of Task 12, which uses 29092.
5. **The console calls Kafka while it is starting, failed or not declared**, including the SSE endpoint. It must get 409 `service-not-ready` with the cause, never a 500, a hang or an empty stream. Pinned in Task 2 (`apiAnswersServiceNotReadyWhenKafkaIsNotRunning`) and Task 5 (`streamAnswersServiceNotReadyBeforeOpening`).

---

## Contracts shared by several tasks

### REST API (`/api/v1/services/kafka`)

| Method and path | Body | Answer |
|---|---|---|
| `GET topics` | | `TopicSummary[]` (internal topics such as `__consumer_offsets` left out) |
| `POST topics` | `NewTopic` | 201 `TopicSummary` |
| `GET topics/{name}` | | `TopicDetails` |
| `DELETE topics/{name}` | | 204 |
| `PATCH topics/{name}/config` | `{config: {key: value}}` (only the editable keys) | `TopicDetails` |
| `POST topics/{name}/messages` | `OutgoingRecord` | `ProducedRecord` |
| `GET topics/{name}/messages/stream?start=&offset=&timestamp=&key=&contains=` | | `text/event-stream` (see "Stream events") |
| `GET groups` | | `GroupSummary[]` |
| `GET groups/{group}` | | `GroupDetails` |
| `POST groups/{group}/offsets/reset` | `OffsetReset` | `GroupDetails`; 409 `conflict` while the group has members |

`start` is one of `latest` (default), `earliest`, `offset` (with `offset`, applied to every partition, clamped to each partition's range) and `timestamp` (with `timestamp` in epoch milliseconds). `key` and `contains` are case-insensitive substrings of the key and of the value, as text.

Editable topic config keys: `retention.ms`, `retention.bytes`, `cleanup.policy`, `max.message.bytes`. Anything else gives 400 "<key> cannot be changed here".

### Domain records (`…services.kafka.domain`)

```java
record TopicSummary(String name, int partitions, long messages /* sum of end − start offsets */) {}
record PartitionInfo(int partition, long startOffset, long endOffset, int leader) {}
record TopicConfigEntry(String name, String value, boolean isDefault, boolean editable) {}
record TopicDetails(String name, List<PartitionInfo> partitions, List<TopicConfigEntry> config, List<TopicGroupLag> groups) {}
record TopicGroupLag(String group, long lag) {}
record NewTopic(String name, int partitions, Long retentionMs /* nullable */) {}
record Content(String text, boolean base64) {}            // base64 when the bytes are not valid UTF-8
record Header(String key, Content value) {}
record OutgoingRecord(String key, String value, List<RecordHeader> headers, Integer partition) {}  // text in, as UTF-8
record RecordHeader(String key, String value) {}
record ProducedRecord(int partition, long offset, Instant timestamp) {}
record KafkaMessage(int partition, long offset, Instant timestamp, Content key /* nullable */, Content value /* nullable: tombstone */, List<Header> headers) {}
record MessageBatch(List<KafkaMessage> messages, long omitted) {}
record GroupSummary(String group, String state, int members, long lag) {}
record GroupMember(String memberId, String clientId, String host, List<String> assignments /* "topic-partition" */) {}
record PartitionOffset(String topic, int partition, long committed, long end, long lag) {}
record GroupDetails(String group, String state, List<GroupMember> members, List<PartitionOffset> offsets) {}
record OffsetReset(String topic, String to /* earliest|latest|timestamp */, Long timestamp) {}
record KafkaSettings(List<TopicDecl> topics) {             // services.kafka in stackemu.yaml
  record TopicDecl(String name, Integer partitions, Map<String, String> config) {}
}
```

Compact constructors turn null lists and maps into empty ones; `TopicDecl.partitions` defaults to 1. `lag` is never negative.

### Stream events (`GET topics/{name}/messages/stream`)

- `messages`: data is a `MessageBatch`. A batch is sent only when it has messages or a non-zero `omitted`.
- `failed`: data is a problem+json body, sent once, and the stream ends. The UI closes its `EventSource` on it and does not reconnect, because a reconnect would replay from the original `start`.

### Problem kinds

The M1 kinds are reused. `KafkaProblems` maps:

| Exception (after unwrapping `ExecutionException`/`CompletionException`) | Problem |
|---|---|
| `UnknownTopicOrPartitionException`, `GroupIdNotFoundException` | `not-found` 404 |
| `TopicExistsException` | `conflict` 409 |
| `GroupNotEmptyException`, `UnknownMemberIdException` | `conflict` 409, "Stop the group's consumers before resetting its offsets" |
| `InvalidTopicException`, `InvalidPartitionsException`, `InvalidReplicationFactorException`, `InvalidConfigurationException`, `InvalidRequestException`, `PolicyViolationException`, `RecordTooLargeException` | `invalid-request` 400, with the exception message |
| `org.apache.kafka.common.errors.TimeoutException` | `service-unreachable` 503, "Kafka did not answer in time: …" |
| any other `KafkaException` | `service-error` 502, "Kafka request failed: …" |

---

### Task 1: Core: network ports and host-port placeholders

A broker advertises the address its clients must use next. For Kafka that address depends on the host port the user chose, and it differs inside and outside the Docker network. Core grows the two pieces any such service needs, without naming Kafka.

**Files:**
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/module/PortSpec.java`
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/DesiredStateFactory.java`
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/Orchestrator.java` (`connection(DesiredService)`)
- Create: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/NotReady.java`
- Modify: `services/aws/src/main/java/.../adapter/rest/CurrentAws.java` (use `NotReady`)
- Test: `core/src/test/java/.../orchestration/DesiredStateFactoryTest.java`, `OrchestratorTest.java`, `NotReadyTest.java`

**Interfaces:**
- Produces: `record PortSpec(String name, int containerPort, int defaultHostPort, int networkPort)`, plus the constructor `PortSpec(String name, int containerPort, int defaultHostPort)` that sets `networkPort = containerPort`. `networkPort` is where StackEmu and other containers on `stackemu-<project>` reach the service; it need not be published.
- Produces: env values may contain `{hostPort:<portName>}`. `DesiredStateFactory` replaces each with that port's bound host port before building the `ContainerRequest`. An unknown port name throws `IllegalStateException("env placeholder {hostPort:x} names no port of <id>")`. The replaced env is part of the spec hash, so changing `port:` recreates the container.
- Produces: `Orchestrator.connection(...)` uses `networkPort` (looked up from the module's `ContainerSpec` by port name) for the internal endpoint when StackEmu runs in a container. `PortBinding` and the spec hash do not change, so running AWS containers are not recreated.
- Produces: `final class NotReady` with `static StackEmuProblem problem(String displayName, Optional<ServiceState> state)`. It returns 409 `service-not-ready` with the detail `"<name> is not declared in stackemu.yaml"`, `"<name> is starting"`, `"<name> failed: <failure detail or 'see the overview'>"`, `"<name> is stopped"`, or `"<name> is not ready yet"`. `CurrentAws` uses it with `"AWS"`, so its messages stay exactly as they are.

- [ ] **Step 1: Write the failing tests.**
  - `DesiredStateFactoryTest.envPlaceholderTakesTheBoundHostPort`: a test module with port `p` (container 9092, default host 9092) and env `ADV=EXTERNAL://localhost:{hostPort:p}`, with `port: 29092` in settings. The request env has `ADV=EXTERNAL://localhost:29092`. The same config without `port:` gives `…:9092`, and the two spec hashes differ.
  - `DesiredStateFactoryTest.unknownPlaceholderPortFails`: env `{hostPort:nope}` throws the message above.
  - `OrchestratorTest.internalEndpointUsesTheNetworkPortInsideAContainer`: with the fake runtime reporting a self container id and a module port `PortSpec("p", 9092, 9092, 19092)`, `connection("a").internal().get("p")` is `Endpoint(<alias>, 19092)`, and `external().get("p")` is `Endpoint("localhost", 9092)`. Outside a container, internal is `Endpoint("127.0.0.1", 9092)`.
  - `NotReadyTest`: one assertion per detail above, for `"Kafka"`.
- [ ] **Step 2: Run** `./mvnw -B -pl core test -Dtest='DesiredStateFactoryTest,OrchestratorTest,NotReadyTest' -Dsurefire.failIfNoSpecifiedTests=false`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Replace placeholders with one `Pattern.compile("\\{hostPort:([a-z0-9-]+)}")` pass over each env value. Move the switch from `CurrentAws.notReadyDetail` into `NotReady`, and delete `notReadyDetail`.
- [ ] **Step 4: Run** `./mvnw -B -pl core,services/aws -am test -DskipUi`. Expected: PASS, with `CurrentAwsTest` unchanged.
- [ ] **Step 5: Commit** with `feat(core): give services a network port and host-port placeholders in their env`.

### Task 2: `services/kafka` module: descriptor, schema, connections, clients

**Files:**
- Create: `services/kafka/pom.xml` (artifact `stackemu-service-kafka`; deps `stackemu-core`, `quarkus-arc`, `quarkus-rest-jackson`, `microprofile-openapi-api`, `org.apache.kafka:kafka-clients`; test deps as in `services/aws`, plus `org.testcontainers:testcontainers-kafka`; the `jandex-maven-plugin`)
- Modify: the root `pom.xml` (module `services/kafka` before `app`) and `app/pom.xml` (depend on it)
- Create: `services/kafka/src/main/java/io/github/erf88/stackemu/services/kafka/application/KafkaModule.java`, `KafkaClients.java`, `Futures.java`
- Create: `services/kafka/src/main/java/.../adapter/rest/CurrentKafka.java`, `KafkaProblems.java`
- Create: `services/kafka/src/main/resources/kafka.schema.json`
- Create: the domain records from "Contracts"
- Test: `services/kafka/src/test/java/.../application/KafkaModuleTest.java`, `.../adapter/rest/KafkaProblemsTest.java`, `app/src/test/java/io/github/erf88/stackemu/app/KafkaApiTest.java`

**Interfaces:**
- Consumes: `PortSpec` with `networkPort`, `{hostPort:…}` and `NotReady` (Task 1); `ProblemTranslator` and `StackEmuProblem` (M1).
- Produces: `KafkaModule implements ServiceModule` (`@ApplicationScoped`), with `static final String ID = "kafka"` and `PORT = "kafka"`.
- Produces: `record KafkaClients(Admin admin, Producer<byte[], byte[]> producer, String bootstrap) implements AutoCloseable`. `static KafkaClients connect(String bootstrap)` sets `request.timeout.ms=10000` and `default.api.timeout.ms=15000` on the admin, and `acks=all`, `linger.ms=0`, `delivery.timeout.ms=15000` on the producer. `Consumer<byte[], byte[]> newReader()` builds a consumer with no `group.id`, `enable.auto.commit=false` and `max.poll.records=500`; the caller owns and closes it.
- Produces: `final class Futures` with `static <T> T get(KafkaFuture<T> future)`. It waits up to 15 s, unwraps `ExecutionException`/`CompletionException` and rethrows a `KafkaException` cause as it is (anything else wrapped in a `KafkaException`), turns a timeout into `org.apache.kafka.common.errors.TimeoutException`, and re-interrupts on `InterruptedException`.
- Produces: `@ApplicationScoped CurrentKafka`, whose `KafkaClients clients()` throws `NotReady.problem("Kafka", state)` while Kafka is not ready. It caches one `KafkaClients` per bootstrap (`host:port` of the internal endpoint) and closes the old one when the bootstrap changes, like `CurrentAws`.
- Produces: `@ApplicationScoped KafkaProblems implements ProblemTranslator`, mapping the table in "Contracts".

- [ ] **Step 1: Write the failing tests.**
  - `KafkaModuleTest.descriptorMatchesTheSpec`: id, display name, color, image with digest, `PortSpec("kafka", 9092, 9092, 19092)`, the env map from Global Constraints exactly, data path `/var/lib/kafka/data`, and `TcpCheck("kafka", 60s)`.
  - `KafkaModuleTest.connectionsGiveTheBootstrapServers`: external `localhost:29092` gives exactly `kafka.bootstrap-servers` = `localhost:29092`.
  - `KafkaModuleTest.schemaAcceptsTheExampleAndRefusesBadTopics`: the `services.kafka` section of `examples/kafka/stackemu.yaml` is valid (create it now with the content in Task 12). Invalid cases: `{name: "a b"}`, `{name: ".."}`, `{name: t, partitions: 0}`, `{name: t, replicas: 3}` (unknown property).
  - `KafkaProblemsTest`: one case per row of the table, each exception also wrapped once in an `ExecutionException`; a non-Kafka error gives empty.
  - `KafkaApiTest.apiAnswersServiceNotReadyWhenKafkaIsNotRunning` (`@QuarkusTest`, no Docker): `GET /api/v1/services/kafka/topics` answers 409 `application/problem+json`, `urn:stackemu:problem:service-not-ready`, detail `Kafka is not declared in stackemu.yaml`. Add a placeholder `TopicResource` with this one GET so the route exists; Task 4 fills it.
- [ ] **Step 2: Run** `./mvnw -B -pl services/kafka,app -am test -DskipUi`. Expected: FAIL (classes missing).
- [ ] **Step 3: Implement.**
  - **`kafka.schema.json`:** `additionalProperties: false` throughout, with `description` and `x-description-pt-BR` on every property. `topics` is an array of objects with `name` (pattern and `not: {enum: [".", ".."]}`), `partitions` (integer 1–1000, default 1) and `config` (object of strings).
  - **`provisioner()`:** returns a no-op `ProvisionReport` until Task 3.
- [ ] **Step 4: Regenerate.** Run `./mvnw test -DupdateSnapshots=true` (`schema/stackemu-v1.json`, `openapi/openapi.json`, the tables in `docs/*/configuration.md`) and `cd ui && npm run gen:api`.
- [ ] **Step 5: Run** `./mvnw -B verify`. Expected: BUILD SUCCESS, with ArchitectureTest now covering the `kafka` slice.
- [ ] **Step 6: Commit** with `feat(kafka): add the Kafka service module in KRaft mode`.

### Task 3: Declared topics provisioner

**Files:**
- Create: `services/kafka/src/main/java/.../application/KafkaProvisioner.java`
- Modify: `KafkaModule.java` (return it)
- Test: `services/kafka/src/test/java/.../application/KafkaProvisionerIT.java`, `services/kafka/src/test/java/.../TestKafka.java` (shared fixture)

**Interfaces:**
- Consumes: `KafkaClients.connect(String)`, `Futures.get`, `KafkaSettings` (Task 2).
- Produces: `KafkaProvisioner implements Provisioner`. It reads `settings` with `treeToValue` (unknown properties ignored), uses `connection.internal().get("kafka")`, and reports topic names in `created`/`existing`, or `"<topic>: <reason>"` in `failed`.
- Produces (test fixture): `TestKafka.start()` returns a started `org.testcontainers.kafka.KafkaContainer` on the image from Global Constraints; `TestKafka.bootstrap(container)` returns `container.getBootstrapServers()`. ITs use `@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")` and one container per test class.

Behaviour:
- One `createTopics` call per run with every missing topic (replication factor 1, the declared partitions and config). Per-topic results come from `CreateTopicsResult.values()`.
- An existing topic goes to `existing` and is never altered. When its partition count differs from the declared one, it also gets a `failed` entry: `"<topic>: has <n> partitions, stackemu.yaml declares <m>; Kafka cannot reduce partitions, delete the topic to recreate it"` (only when declared < actual), or `"<topic>: has <n> partitions, stackemu.yaml declares <m>"` otherwise. Ruling: the provisioner never changes existing topics, matching §6.2's "create what is missing".

- [ ] **Step 1: Write the failing ITs.**
  - `createsEveryDeclaredTopic`: `orders.created` (3 partitions, `retention.ms=3600000`) and `audit` give both in `created`. `describeTopics` shows 3 and 1 partitions, and `describeConfigs` shows `retention.ms=3600000`.
  - `secondRunReportsExistingAndChangesNothing`.
  - `aPartitionMismatchIsReportedNotApplied`: create `payments` with 6 partitions directly, declare 2. `existing` has `payments`; `failed` has the "cannot reduce" message; the topic still has 6.
  - `oneBadTopicFailsAlone`: `{name: ok}` and `{name: bad, config: {"retention.ms": "soon"}}`. `created` is `[ok]`, and `failed` has one entry starting with `bad: `.
- [ ] **Step 2: Run** the ITs inside WSL with the proven command (`-Dtest=KafkaProvisionerIT`). Expected: FAIL.
- [ ] **Step 3: Implement** `KafkaProvisioner`.
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(kafka): create declared topics`.

### Task 4: Topic operations and REST

**Files:**
- Create: `services/kafka/src/main/java/.../application/TopicOperations.java`
- Create: `services/kafka/src/main/java/.../adapter/rest/TopicResource.java` (replaces the placeholder)
- Test: `services/kafka/src/test/java/.../application/TopicOperationsIT.java`, extend `app/src/test/java/.../KafkaApiTest.java`

**Interfaces:**
- Consumes: `KafkaClients`, `Futures`, `CurrentKafka` (Task 2).
- Produces: `TopicOperations(KafkaClients clients)` with `List<TopicSummary> topics()`, `TopicDetails topic(String name)`, `TopicSummary create(NewTopic)`, `void delete(String name)`, `TopicDetails configure(String name, Map<String, String> changes)`, `ProducedRecord produce(String topic, OutgoingRecord record)`.
- Produces: `TopicResource` with the topic rows of the REST table, except the stream (Task 5). `POST topics` answers 201 with `Location: …/topics/<name>`.

Behaviour:
- `topics()`: `listTopics()` without internal topics, then one `describeTopics` and one `listOffsets` for earliest and one for latest over all partitions. That is four admin calls whatever the topic count.
- `topic(name)`: the partitions with offsets and leader; the config from `describeConfigs`, every entry with `isDefault` from its source, sorted by name, and `editable` for the four editable keys; `groups` is every group with committed offsets on this topic and its summed lag (Task 6 computes lag; until it lands, `groups` is empty and this task's IT does not assert it).
- `create`: blank name, or partitions < 1, gives 400 before Kafka is called. `retentionMs` becomes `retention.ms`.
- `configure`: a key outside the editable four gives 400 "<key> cannot be changed here". Otherwise one `incrementalAlterConfigs` with `SET` operations.
- `produce`: key and value are sent as UTF-8 (a null value is a tombstone); headers as UTF-8 bytes. `partition`, when given, must be within range, else 400 "partition <p> does not exist; <topic> has <n>". Waits for the send with a 15 s bound.

- [ ] **Step 1: Write the failing tests.**
  - `TopicOperationsIT.createListDescribeAndDelete`: create `t1` with 3 partitions and `retentionMs` 60000. `topics()` has `TopicSummary("t1", 3, 0)`, and `topic("t1").config()` has `retention.ms` `60000`, `editable` true, `isDefault` false. After `delete`, `topics()` has no `t1`.
  - `TopicOperationsIT.produceGoesToTheChosenPartitionAndCounts`: produce three records to partition 2 with a header `trace=abc`. Each `ProducedRecord` has partition 2, with offsets 0, 1 and 2; `topic(...)` shows end offset 3 on partition 2; `topics()` shows `messages` 3.
  - `TopicOperationsIT.configureChangesOnlyEditableKeys`: `retention.ms=1000` is applied; `{"segment.bytes": "1"}` gives a 400 `StackEmuProblem`.
  - `KafkaApiTest.createTopicValidatesBeforeKafka` (no Docker, with `CurrentKafka` mocked like `AwsApiTest` does for AWS, pointing at a closed local port): `{}`, `{"name":" "}`, and `{"name":"t","partitions":0}` each give 400 `invalid-request`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types. **Commit** with `feat(kafka): manage topics and produce records`.

### Task 5: Live message tail over SSE

**Files:**
- Create: `services/kafka/src/main/java/.../application/MessageTail.java`, `TailStart.java`
- Create: `services/kafka/src/main/java/.../adapter/rest/MessageStreamResource.java`
- Test: `services/kafka/src/test/java/.../application/MessageTailTest.java` (with `MockConsumer`), `.../adapter/rest/MessageStreamResourceTest.java`, `.../application/MessageTailIT.java`, extend `KafkaApiTest`

**Interfaces:**
- Consumes: `KafkaClients.newReader()`, `CurrentKafka` (Task 2); `TopicOperations` partition lookup (Task 4).
- Produces: `sealed interface TailStart` with `Latest`, `Earliest`, `Offset(long offset)` and `Timestamp(Instant at)`, and `static TailStart parse(String start, Long offset, Long timestamp)`. A missing `offset`/`timestamp` for its mode gives 400.
- Produces: `final class MessageTail implements AutoCloseable`, built with `MessageTail(Consumer<byte[], byte[]> consumer, String topic, TailStart start, String keyFilter, String valueFilter)`. It assigns every partition of the topic, seeks by `start` (`offsetsForTimes` for a timestamp; past the end means the end), and exposes `MessageBatch next()`. `next()` polls once (100 ms at most), decodes and filters, and returns up to 50 pending messages with the number omitted since the previous batch. It never sleeps; pacing belongs to the caller. `close()` closes the consumer and is safe to call from another thread, through `consumer.wakeup()`.
- Produces: `MessageStreamResource` `GET topics/{name}/messages/stream`, `@Produces(SERVER_SENT_EVENTS)`, returning `Multi<OutboundSseEvent>`. It resolves the clients and opens the tail before returning, so not-ready and not-found answer as plain problem+json. Then a virtual thread loops `next()` every 250 ms, emits `messages` events, and ends with one `failed` event if the tail throws. On cancellation or termination it calls `tail.close()`.
- Produces: an `@APIResponse(responseCode = "200", content = @Content(mediaType = "text/event-stream", schema = @Schema(implementation = MessageBatch.class)))`, so the UI gets the batch type.

Behaviour:
- Decoding: bytes that are valid UTF-8 (strict `CharsetDecoder` with `REPORT`) become `Content(text, false)`; anything else is `Content(base64, true)`. A null key or value stays null.
- Filters match case-insensitively on `Content.text`; an empty filter matches everything; a null key never matches a key filter.
- Live mode (`Latest`): pending keeps at most 1,000 messages; beyond that the oldest are dropped and counted as omitted.
- History modes: when pending reaches 1,000 the tail pauses its partitions (`consumer.pause`), and resumes them when pending falls below 500. Nothing is omitted.

- [ ] **Step 1: Write the failing unit tests** (`MockConsumer` with 3 partitions, records added through `addRecord`).
  - `historyReadOmitsNothingAndBatchesBy50`: 3,000 records from `Earliest`; draining `next()` gives 3,000 messages in total, each batch ≤ 50, `omitted` always 0, and per-partition order kept.
  - `liveTailDropsTheOldestBeyond1000`: `Latest`, then 3,000 new records before the first `next()`. The first batch has `omitted` 2,000; draining gives the last 1,000 in order.
  - `filtersMatchKeyAndValueIgnoringCase`: key filter `ORD` matches key `order-1`, not a null key; value filter `paid` matches `{"status":"PAID"}`.
  - `binaryAndNullContentSurvive`: key bytes `{(byte) 0xff}` give `Content("/w==", true)`; a null value is null; a header value `0xfe 0x00` is base64.
  - `startsAtAnOffsetAndAtATimestamp`: `Offset(5)` begins at offset 5 on each partition (clamped to the end on a shorter one); `Timestamp` uses the offsets `offsetsForTimes` gives.
  - `closeFromAnotherThreadEndsAPoll`.
- [ ] **Step 2: Write the failing adapter tests.**
  - `MessageStreamResourceTest.cancellingTheStreamClosesTheTail`: build the `Multi` with a fake tail (a test subclass of `MessageTail` over an empty `MockConsumer`), subscribe, cancel; `close()` is called within 1 s.
  - `MessageStreamResourceTest.aFailingTailEndsWithOneFailedEvent`: the tail throws `UnknownTopicOrPartitionException` on its second `next()`; the stream emits one `failed` event whose data has `type` `urn:stackemu:problem:not-found`, then completes.
  - `KafkaApiTest.streamAnswersServiceNotReadyBeforeOpening`: `GET …/topics/t/messages/stream` gives 409 problem+json, not `text/event-stream`.
  - `KafkaApiTest.streamRefusesAnOffsetStartWithoutAnOffset`: `start=offset` without `offset` gives 400.
- [ ] **Step 3: Write the failing IT** `MessageTailIT.seesRecordsProducedAfterItOpened`: open a `Latest` tail, produce 5 records, drain for at most 5 s, and get all 5 with their keys and headers.
- [ ] **Step 4: Run** the tests. Expected: FAIL.
- [ ] **Step 5: Implement.** In the adapter, use `Multi.createFrom().emitter(...)` with `emitter.onTermination(tail::close)`. The loop runs on `Thread.ofVirtual()`, sleeps the rest of each 250 ms tick, and stops when the emitter is cancelled.
- [ ] **Step 6: Run** the tests. Expected: PASS.
- [ ] **Step 7: Regenerate** OpenAPI and the UI types. **Commit** with `feat(kafka): stream topic messages live over SSE`.

### Task 6: Consumer groups, lag and offset reset

**Files:**
- Create: `services/kafka/src/main/java/.../application/GroupOperations.java`
- Create: `services/kafka/src/main/java/.../adapter/rest/GroupResource.java`
- Modify: `TopicOperations.topic` (fill `groups` through `GroupOperations`)
- Test: `services/kafka/src/test/java/.../application/GroupOperationsIT.java`

**Interfaces:**
- Consumes: `KafkaClients`, `Futures` (Task 2); `TopicOperations` (Task 4).
- Produces: `GroupOperations(KafkaClients clients)` with `List<GroupSummary> groups()`, `GroupDetails group(String group)`, `GroupDetails reset(String group, OffsetReset reset)`, and `List<TopicGroupLag> lagOn(String topic)`.

Behaviour:
- `groups()`: `listGroups` limited to the classic and consumer protocols, `describeConsumerGroups` for state and members, and lag summed from `listConsumerGroupOffsets` against `listOffsets(latest)`, batched across groups.
- `lag = max(0, end − committed)`. A partition with no committed offset is left out.
- `reset`: `to` is `earliest`, `latest` or `timestamp` (with `timestamp`). It applies to every partition of `topic` and uses `alterConsumerGroupOffsets`. A group with members gives 409 with the Contracts message before Kafka is called, and `GroupNotEmptyException` maps to the same message if a member joins in between. An unknown `to`, or `timestamp` without a value, gives 400.

- [ ] **Step 1: Write the failing ITs.** A helper consumes with `group.id=billing` and commits after reading 2 of 5 records produced to `invoices`.
  - `groupsShowStateMembersAndLag`: with the helper closed, `groups()` has `billing` with state `Empty`, 0 members and lag 3; `group("billing").offsets()` has `invoices` partition 0 with committed 2, end 5 and lag 3.
  - `topicDetailsListTheGroupsReadingIt`: `topic("invoices").groups()` is `[TopicGroupLag("billing", 3)]`.
  - `resetToEarliestAndLatest`: reset to earliest gives committed 0 and lag 5; to latest gives lag 0.
  - `resetRefusedWhileTheGroupHasMembers`: with the helper still subscribed and polling, `reset` throws a 409 `StackEmuProblem` with the Contracts message.
- [ ] **Step 2: Run** the ITs. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** OpenAPI and the UI types. **Commit** with `feat(kafka): show consumer groups with lag and reset their offsets`.

### Task 7: Shared UI: `LiveTable`, sparkline, service layout

**Files:**
- Add dep: `@tanstack/react-virtual`
- Create: `ui/src/components/live/LiveTable.tsx`, `LiveTable.stories.tsx`, `LiveTable.test.tsx`
- Create: `ui/src/components/resource/Sparkline.tsx`; modify `MetricCard.tsx` and its story
- Create: `ui/src/services/ServiceLayout.tsx`, `ServiceLayout.test.tsx`; modify `ui/src/services/aws/AwsLayout.tsx` to use it

**Interfaces:**
- Produces `LiveTable`:
  ```ts
  LiveTable<T>(props: {
    rows: T[];                 // oldest first; the caller caps it at 1,000
    received: number;          // total rows ever received, so a pause can count what is new
    rowKey: (row: T) => string;
    columns: { id: string; header: string; cell: (row: T) => ReactNode; width?: string }[];
    paused: boolean;
    onPausedChange: (paused: boolean) => void;
    label: string;             // accessible name of the table
    renderDetail?: (row: T) => ReactNode;  // shown when a row is expanded
    empty: ReactNode;
  })
  ```
  It is virtualized with `useVirtualizer`. It follows the newest row only while the view is scrolled to the bottom. When the user has scrolled up, or while `paused`, it keeps the rows it showed and offers a "N new messages" button that resumes and scrolls to the end. A polite live region announces the new count at most once every 2 s. Rows expand with Enter or a click. With `prefers-reduced-motion` it scrolls without smooth behaviour.
- Produces `MetricCard(props: { label; value; hint?; points?: number[] })`. With `points` (2 or more) it draws `Sparkline`, an `aria-hidden` SVG polyline in `currentColor` 80×24, scaled to min–max.
- Produces `ServiceLayout(props: { serviceId: string; serviceName: string; groups: ServiceGroup[]; filterLabel: string; children?: ReactNode })`, where `ServiceGroup = { id; label; query: UseQueryResult<string[]>-like (isPending, isError, error); names?: string[]; onCreate?: () => void; base: string }`. It holds what `AwsLayout` does today: the not-ready screen with its next-step text, the refetch of failed lists when the service turns ready (including a not-ready answer that lands later), per-group failures, and `ResourceList` beside `<Outlet/>`. The `aws.notReady.*`, `aws.unavailable` and `aws.backToOverview` strings move to a `service.*` namespace with `{{name}}`.

- [ ] **Step 1: Write the failing tests.**
  - `LiveTable.test.tsx` › `followsNewRowsAtTheBottom`; › `pausingKeepsTheRowsAndCountsNewOnes` (pause, add 3 rows, `received` +3: the button reads "3 new messages" and the old rows stay); › `expandsARowWithEnter`.
  - `MetricCard` story test (or unit) › `drawsASparklineFromPoints`: a polyline with as many points as given.
  - `ServiceLayout.test.tsx`: move the not-ready, recovery and group-failure tests from `AwsLayout.test.tsx`, parametrized on a fake service.
- [ ] **Step 2: Run** `cd ui && npm test -- --run src/components src/services`. Expected: FAIL.
- [ ] **Step 3: Implement**, then reduce `AwsLayout` to its groups and create dialogs on top of `ServiceLayout`.
- [ ] **Step 4: Run** `npm run check`, `npm run typecheck`, `npm test -- --run`, `npm run test:stories`. Expected: PASS, with every existing AWS test still green.
- [ ] **Step 5: Commit** with `feat(ui): add LiveTable, metric sparklines and a shared service layout`.

### Task 8: Kafka in the rail, its resource list and API hooks

**Files:**
- Create: `ui/src/services/kafka/KafkaMark.tsx` (Simple Icons `apachekafka` path), `api.ts`, `mocks.ts`, `KafkaLayout.tsx`, `KafkaLayout.test.tsx`
- Create: `ui/src/routes/services.kafka.tsx`, `services.kafka.index.tsx`
- Modify: `ui/src/services/manifest.ts`, `ui/src/brand/services.ts`, `ui/src/brand/README.md`, `ui/src/i18n/en.json`, `ui/src/i18n/pt-BR.json`

**Interfaces:**
- Consumes: `ServiceLayout` (Task 7); the generated API types (Tasks 2–6).
- Produces: `serviceManifest.kafka = { path: "/services/kafka" }`; `serviceBrands.kafka` with label `Kafka`, colors light `#7c3aed` and dark `#a78bfa`, source `Simple Icons 15.x (apachekafka)`, license `CC0-1.0`.
- Produces, in `api.ts`: `kafkaKeys` (`topics`, `topic(name)`, `groups`, `group(name)`), the hooks `useTopics()`, `useTopic(name)` (`refetchInterval` 5000), `useGroups()`, `useGroup(name)` (`refetchInterval` 5000), and `topicStreamUrl(topic, options)`.
- Produces: `kafkaHandlers` and `kafkaFixtures` for MSW, used by Tasks 9–11.

The layout has two groups: Topics (items `/services/kafka/topics/<name>`, badge `<n>p`, `onCreate` opens the create-topic dialog of Task 9) and Consumer groups (items `/services/kafka/groups/<group>`, no create).

- [ ] **Step 1: Write the failing tests.**
  - `KafkaLayout.test.tsx` › `listsTopicsWithPartitionsAndGroups`.
  - `KafkaLayout.test.tsx` › `showsTheNotReadyStateWithTheCause` (through `ServiceLayout`).
  - `brand/services.test.ts`: the existing contrast test now covers Kafka's two colors.
  - `ServiceRail.test.tsx` › `showsKafkaWhenItRuns`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the `kafka.*` keys in both locales.
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): register Kafka in the rail with its topics and groups`.

### Task 9: Topic page: overview, configuration, produce, create and delete

**Files:**
- Create: `ui/src/services/kafka/topics/TopicPage.tsx`, `TopicOverview.tsx`, `TopicConfigForm.tsx`, `ProduceDialog.tsx`, `CreateTopicDialog.tsx`
- Create: `ui/src/routes/services.kafka.topics.$topic.tsx` (search param `tab?: "overview" | "messages" | "groups" | "config"`)
- Test: `ui/src/services/kafka/topics/TopicPage.test.tsx`

Behaviour:
- The header shows the name, a "<n> partitions" badge, and the actions Produce and Delete topic (`ConfirmDialog` typing the name). The tabs are Overview, Messages (Task 10), Groups and Config.
- Overview has `MetricCard`s for Messages (sum of end − start), Rate (messages per second from the change in summed end offsets between two refetches, with a sparkline of the last 30 values kept in component state) and Total lag (sum over groups), then a partitions table (partition, start, end, leader).
- Groups lists `TopicDetails.groups` with lag, each linking to its group page.
- Config lists every entry (non-default first, then the rest collapsed under "Defaults"). The four editable keys are inputs; only changed keys are sent.
- Produce: key (input), value (`PayloadEditor`, JSON help when the text starts with `{` or `[`), header rows (key, value; blank rows skipped), and optional partition (number, 0 to n−1). On success it shows "Produced to partition <p> at offset <o>" and keeps the form.
- Create topic: name, partitions (default 1) and retention (hours, optional, sent as `retentionMs`).

- [ ] **Step 1: Write the failing tests.**
  - `showsMetricsAndPartitions`.
  - `rateComesFromTheChangeInEndOffsets`: two topic answers 5 s apart with end offsets summing 100 and then 150 show a rate of "10/s".
  - `producesWithHeadersToAChosenPartition` (MSW receives the exact body).
  - `configSavesOnlyChangedEditableKeys`.
  - `createTopicSendsRetentionInMilliseconds` (2 hours → 7,200,000).
  - `deleteTopicNeedsItsName`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** After a mutation, invalidate the matching `kafkaKeys`. Dialogs reset their drafts and errors on close.
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): show Kafka topics with rate, partitions and config, and produce records`.

### Task 10: Live messages tab

**Files:**
- Create: `ui/src/services/kafka/topics/useTopicStream.ts`, `useTopicStream.test.ts`, `MessagesTab.tsx`, `MessageDetail.tsx`
- Modify: `TopicPage.tsx` (the Messages tab), `ui/src/test/event-source.ts` (if the fake lacks named events or `close` tracking)
- Test: `ui/src/services/kafka/topics/MessagesTab.test.tsx`

**Interfaces:**
- Consumes: `LiveTable` (Task 7); `topicStreamUrl` (Task 8); `MessageBatch` and `KafkaMessage` types.
- Produces: `useTopicStream(topic: string, options: { start: "latest" | "earliest" | "offset" | "timestamp"; offset?: number; timestamp?: number; key?: string; contains?: string })`, returning `{ rows: KafkaMessage[]; received: number; omitted: number; state: "connecting" | "live" | "stopped"; error?: string; restart: () => void }`. It opens one `EventSource`, appends each batch and caps `rows` at 1,000 (dropping the oldest), and adds up `omitted`. It closes the source on `failed` (state `stopped`, `error` from the problem's `detail`) and on unmount. A changed `options` closes the old source and opens a new one with empty rows. A transport error also stops it, with no automatic reconnect.

Behaviour:
- The toolbar has the start select (Latest, Earliest, From offset, From time, the last two with their input), Key and Content filters (applied on Enter or blur), a "● live" status, and Pause/Resume.
- Columns: partition, offset, time (local), key (base64 values marked "binary"), value (one line, cut at 200 characters).
- An expanded row shows `PayloadViewer` for the value (JSON when it parses), and the headers as a key/value list.
- `omitted > 0` shows "<n> messages skipped to keep up. Narrow the stream with a filter or a later start."
- `stopped` shows the error with a Reconnect button that calls `restart`.

- [ ] **Step 1: Write the failing tests** (with the fake `EventSource`).
  - `useTopicStream.test.ts` › `appendsBatchesAndCapsAt1000`; › `closesOnFailedAndReportsTheCause`; › `reopensWhenTheOptionsChange` (the new URL carries `start=earliest&key=ord`).
  - `MessagesTab.test.tsx` › `showsMessagesAsTheyArrive`; › `expandsAMessageToItsHeadersAndPrettyValue`; › `marksBinaryKeys`; › `warnsWhenMessagesWereSkipped`; › `pauseHoldsTheTableAndCountsNewMessages`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): browse Kafka messages live, from an offset or a time`.

### Task 11: Consumer group page

**Files:**
- Create: `ui/src/services/kafka/groups/GroupPage.tsx`, `ResetOffsetsDialog.tsx`
- Create: `ui/src/routes/services.kafka.groups.$group.tsx`
- Test: `ui/src/services/kafka/groups/GroupPage.test.tsx`

Behaviour:
- The header shows the group, its state as a `StatusBadge`-style badge, and a Total lag `MetricCard`.
- There is a members table (client id, host, assignments), and an offsets table grouped by topic (partition, committed, end, lag; lag > 0 is highlighted).
- Reset offsets, per topic: to earliest, to latest, or to a time. It is a `ConfirmDialog` that types the group name. While the group has members the button is disabled, with the text "Stop the group's consumers to reset its offsets". A 409 that still comes back is shown inside the dialog.

- [ ] **Step 1: Write the failing tests.**
  - `showsMembersAndLagPerPartition`.
  - `resetsATopicToEarliestAfterTypingTheGroup` (MSW receives `{topic, to: "earliest"}`).
  - `resetIsDisabledWhileTheGroupHasMembers`.
  - `showsTheConflictFromTheServer`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): inspect Kafka consumer groups and reset their offsets`.

### Task 12: Example, docs and end-to-end tests

**Files:**
- Create: `examples/kafka/stackemu.yaml` (finalize the Task 2 version) and `e2e/fixtures/kafka/stackemu.yaml`
- Create: `e2e/tests/kafka.spec.ts`
- Modify: `e2e/stacks.ts` (`kafka: { fixture: "kafka", url: "http://localhost:17076" }`, project `e2e-kafka` in `PROJECTS`)
- Create: `docs/en/services/kafka.md`, `docs/pt-BR/services/kafka.md`
- Modify: `README.md`, `README.pt-BR.md` (Kafka row: "available"), `docs/en/getting-started.md`, `docs/pt-BR/getting-started.md` (link the Kafka page)

Example content:
```yaml
version: 1
project: shop
services:
  kafka:
    topics:
      - { name: orders.created, partitions: 3 }
      - { name: audit, config: { retention.ms: "86400000" } }
```

The e2e fixture is the same with `project: e2e-kafka` and `port: 29092`. The non-default port proves the advertised listener follows the override, and it keeps clear of a developer's own Kafka on 9092.

- [ ] **Step 1: Write the e2e tests** against the built image with the `kafka` fixture.
  - `declared topics appear with their partitions`: `orders.created` shows "3p", and the overview's connection block shows `localhost:29092`.
  - `a produced message shows up live`: open Messages on `orders.created`, produce key `order-1` with a JSON value and a header from the Produce dialog, then see the row; expanding it shows the header and the formatted JSON.
  - `a consumer group shows its lag`: inside the Kafka container, run `/opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:19092 --topic audit --group e2e-readers --from-beginning --max-messages 1` after producing 3 messages to `audit` (through `E2E_DOCKER exec`). The group page `e2e-readers` then shows lag 2, and reset to latest makes it 0.
  - `an application on the host reaches Kafka on the overridden port`: a Node `net` connection to `localhost:29092` succeeds, and a metadata request made with `/opt/kafka/bin/kafka-broker-api-versions.sh --bootstrap-server localhost:29092`, run through `E2E_DOCKER run --rm --network host` on the same image, exits 0.
- [ ] **Step 2: Run** the e2e suite with the proven WSL command (`MSYS_NO_PATHCONV=1`, `E2E_DOCKER="wsl.exe -e docker"`, `E2E_FIXTURES_HOST_DIR=…/e2e/fixtures`). Expected: every test PASSES. If any fail, debug them before you continue.
- [ ] **Step 3: Write `services/kafka.md`** in en and pt-BR, covering:
  - what is supported (spec §7 Kafka);
  - the yaml section with the example;
  - the two listeners: `localhost:<port>` from the host, `kafka:19092` from a container on `stackemu-<project>`, with the `docker run --network` line;
  - `spring.kafka.bootstrap-servers` and the `kafka-console-*` CLI examples;
  - the message browser reads without a consumer group, so it never moves an application's offsets;
  - what the skipped-messages notice means.

  Known limitations: one broker (replication factor 1); no SASL or TLS; partitions are never reduced, and the provisioner never alters an existing topic; the browser caps at 200 messages a second.
- [ ] **Step 4: Run** `node tools/check-translations.mjs` and `./mvnw -B verify`. Expected: success.
- [ ] **Step 5: Commit** with `docs(kafka): document the Kafka module and cover it end to end`.

---

## Out of scope (cut on purpose)

SASL, TLS and multi-broker clusters (they belong to external mode, 1.1). Schema Registry, Avro and Protobuf decoding. Transactions and exactly-once producing. Adding partitions to an existing topic. Deleting consumer groups. TanStack Table (the live columns are fixed, so `LiveTable` uses TanStack Virtual alone). The command palette.
