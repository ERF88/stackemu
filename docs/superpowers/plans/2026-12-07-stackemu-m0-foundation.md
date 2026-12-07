# StackEmu Platform M0 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new `stackemu` repository whose image, started with `docker run` and the Docker socket, reads the project's `stackemu.yaml`, reconciles its services through the Docker Engine API, and shows the overview console. M0 ships no service modules (AWS arrives in M1); it ships the platform every module plugs into, plus the docs, design system, and CI of a public project.

**Architecture:** Maven reactor with `core` (pure Java: config, module contract, reconciliation, orchestration, events), `runtime-docker` (Docker Engine adapter and network health probe), `app` (Quarkus: REST `/api/v1`, SSE, local-request security, serves the UI through Quinoa), `ui` (React SPA), and `e2e` (Playwright against the built image). Services are `ServiceModule` beans the core never names.

**Tech Stack:** Java 25, Quarkus ≥ 3.40.1, docker-java (httpclient5 transport), Jackson + jackson-dataformat-yaml, networknt json-schema-validator (draft 2020-12), JUnit 5, AssertJ, ArchUnit, RestAssured, Testcontainers; React 19, TypeScript strict, Vite, TanStack Router + Query, shadcn/ui (Radix), Tailwind CSS v4, lucide-react, i18next, Biome, Vitest, Testing Library, MSW, Storybook (a11y addon), culori; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` (sections 5, 6, 8, 10–13 drive M0).

## Global Constraints

- New repository folder: `C:\Users\erf_3\Documents\Projetos\stackemu-platform` (Windows folder names are case-insensitive, so `stackemu` would collide with the prototype's `StackEmu`). Creating or pushing the GitHub repository `ERF88/stackemu` needs the user's explicit OK; M0 is local commits only.
- Java 25 (`maven.compiler.release=25`), Node 24, Maven via wrapper (`./mvnw`). Group id `io.github.erf88.stackemu`, base package `io.github.erf88.stackemu`.
- Console port `7070` (`STACKEMU_PORT`). Default host ports: AWS 4566, Kafka 9092, RabbitMQ AMQP 5672, WireMock 8089 (they belong to M1+ modules; M0 only needs the mechanism).
- Published ports bind to `127.0.0.1` by default (`STACKEMU_BIND_ADDRESS`).
- Docker labels on everything StackEmu creates: `dev.stackemu.project`, `dev.stackemu.service`, `dev.stackemu.version`, plus `dev.stackemu.spec-hash` (this plan's addition, used to detect changed services). Never touch a container without `dev.stackemu.project`.
- Names: network `stackemu-<project>`, container `stackemu-<project>-<service>`, volume `stackemu-<project>-<service>`.
- Config file is exactly `<project dir>/stackemu.yaml`; project dir is `STACKEMU_PROJECT_DIR` (default `/project`). Other env vars: `STACKEMU_ALLOWED_HOSTS` (default `localhost,127.0.0.1,[::1]`), `STACKEMU_KEEP_SERVICES` (default `false`), `STACKEMU_LOG_LEVEL` (default `INFO`). None required.
- Errors are RFC 9457 `application/problem+json` with `type` = `urn:stackemu:problem:<kind>`, kind ∈ `invalid`, `forbidden`, `not-found`, `conflict`, `unsupported`, `failed`, `service-unavailable`.
- Nothing fetched from the internet at runtime: fonts via `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`, icons bundled.
- Colors (spec 8.2): accent `#4f46e5` light / `#6366f1` dark; neutrals `#fbfbfc`→`#1c2024` light, `#111113`→`#edeef0` dark; success `#166534` on `#dcfce7`, warning `#92400e` on `#fef3c7`, danger `#991b1b` on `#fee2e2` (dark: `#86efac`, `#fbbf24`, `#fca5a5`). All text pairs ≥ 4.5:1, non-text UI ≥ 3:1, both themes.
- Type scale 11/12/13/15/18/24 px; spacing multiples of 4 px; radius 6 px controls, 8–10 px cards; densities comfortable (default) and compact.
- UI languages `en` (default, key source) and `pt-BR`; themes system/light/dark.
- Public docs: English source; pt-BR translation of README, getting started, configuration, services, SECURITY, CONTRIBUTING. ADRs, `architecture.md`, `design-system.md` English only.
- Commits: Conventional Commits, each ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push.
- Docker on the development machine runs inside WSL. Tests that need a Docker daemon are gated by `STACKEMU_DOCKER_TESTS=true` and read `DOCKER_HOST`; run them where a daemon is reachable (inside WSL, or with `DOCKER_HOST` pointing at it). CI runs them on `ubuntu-latest`.
- Downloading files (license texts, Docker images) needs the user's OK in the session; ask once with the list.

## Review Focus

1. **Docker socket not mounted or permission denied** → the console still starts and the overview shows "Docker is unavailable" with the `-v /var/run/docker.sock:/var/run/docker.sock` fix, instead of crashing. Test in Task 5 (`applyReportsDockerUnavailable`) and Task 7 (`platformReportsRuntimeUnavailable`).
2. **`stackemu.yaml` edited while running** → "Reload configuration" re-reads the file and reconciles only what changed. Test in Task 7 (`reloadRereadsTheConfigFile`).
3. **Host port already taken by another program or another project** → that service is `failed` with cause `PORT_IN_USE` naming the port and the `port:` override; other services still start. Test in Task 5 (`portInUseFailsOnlyThatService`).
4. **YAML syntax error** (tab indentation, unclosed quote) → `invalid` with the line number, not a stack trace. Test in Task 3 (`syntaxErrorReportsLine`).
5. **Image missing and no network** → `failed` with cause `IMAGE_UNAVAILABLE` naming the image. Test in Task 5 (`missingImageWithoutNetworkFails`).

---

### Task 1: Repository skeleton and build

**Files:**
- Create: `pom.xml` (reactor: `core`, `runtime-docker`, `app`), `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`, `core/pom.xml`, `runtime-docker/pom.xml`, `app/pom.xml`, `.gitignore`, `.gitattributes` (`* text=auto eol=lf`, `*.cmd eol=crlf`), `.editorconfig`
- Create: `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` and `docs/superpowers/plans/2026-12-07-stackemu-m0-foundation.md` (copied from the prototype repo)
- Test: `app/src/test/java/io/github/erf88/stackemu/ArchitectureTest.java`

**Interfaces:**
- Produces: package roots `io.github.erf88.stackemu.core`, `…runtime.docker`, `…app`; root `pom.xml` manages versions of every library in the Tech Stack line and configures Spotless (google-java-format) for all modules.

- [ ] **Step 1:** `git init` in `C:\Users\erf_3\Documents\Projetos\stackemu-platform`, generate the Maven wrapper (`mvn -N wrapper:wrapper -Dmaven=3.9.9`), write the poms. `app` uses the Quarkus BOM and depends on `core` and `runtime-docker`; `core` depends only on Jackson and the JSON-schema validator.
- [ ] **Step 2: Write the failing test** `ArchitectureTest` with ArchUnit rules:
  - `coreHasNoFrameworkDependencies`: classes in `..core..` do not depend on `io.quarkus..`, `jakarta..`, `com.github.dockerjava..`, `..runtime..`, `..app..`.
  - `runtimeDependsOnlyOnCore`: classes in `..runtime..` do not depend on `..app..`, `io.quarkus..`.
  - `apiDoesNotReachDocker`: classes in `..app.api..` do not depend on `com.github.dockerjava..`.
- [ ] **Step 3:** Run `./mvnw -B verify`. Expected: FAIL (no classes imported → add one `package-info.java` per root package so the rules evaluate; ArchUnit fails on empty imports by default — keep `allowEmptyShould(false)`).
- [ ] **Step 4:** Add the `package-info.java` files. Run `./mvnw -B verify`. Expected: BUILD SUCCESS, Spotless check included.
- [ ] **Step 5: Commit** `build: scaffold the Maven reactor with architecture rules`.

### Task 2: Service module contract and registry

**Files:**
- Create: `core/src/main/java/io/github/erf88/stackemu/core/module/{ServiceModule,ServiceDescriptor,ContainerSpec,PortSpec,HealthCheck,Provisioner,ProvisionReport,ConnectionInfo,ServiceConnection,Endpoint,ModuleRegistry}.java`
- Test: `core/src/test/java/io/github/erf88/stackemu/core/module/ModuleRegistryTest.java`, `core/src/test/java/io/github/erf88/stackemu/core/testing/FakeModule.java` (test fixture reused by later tasks)

**Interfaces:**
- Produces:
  ```java
  public interface ServiceModule {
    ServiceDescriptor descriptor();
    JsonNode configSchema();                                   // JSON Schema of services.<id> body
    Provisioner provisioner();
    List<ConnectionInfo> connections(ServiceConnection connection);
  }
  record ServiceDescriptor(String id, String displayName, String color, ContainerSpec container, HealthCheck health)
  record ContainerSpec(String image, List<PortSpec> ports, Map<String,String> env, List<String> command, Optional<String> dataPath)
  record PortSpec(String name, int containerPort, int defaultHostPort)       // ports.get(0) is the primary port
  sealed interface HealthCheck { Duration startTimeout(); }
    record HttpCheck(String portName, String path, Duration startTimeout) implements HealthCheck
    record TcpCheck(String portName, Duration startTimeout) implements HealthCheck
  interface Provisioner { ProvisionReport provision(ServiceConnection connection, JsonNode settings); }
  record ProvisionReport(List<String> created, List<String> existing, List<String> failed)
  record Endpoint(String host, int port)
  record ServiceConnection(String serviceId, Map<String,Endpoint> internal, Map<String,Endpoint> external, Map<String,String> credentials)  // keyed by PortSpec.name
  record ConnectionInfo(String key, String label, String value)               // key is dotted lower-case, e.g. "aws.endpoint"
  final class ModuleRegistry { ModuleRegistry(List<ServiceModule> modules); Optional<ServiceModule> find(String id); List<ServiceModule> all(); }
  ```
- `FakeModule(String id, int containerPort, int hostPort)` returns `traefik/whoami:v1.10` on port name `http`, `HttpCheck("http","/",30s)`, a provisioner that records calls, and one connection `"<id>.endpoint"`.

- [ ] **Step 1: Write failing tests** in `ModuleRegistryTest`:
  - `rejectsDuplicateIds`: two modules with id `kafka` → `IllegalArgumentException` whose message contains `kafka`.
  - `rejectsInvalidIds`: id `Kafka_1` → `IllegalArgumentException` (pattern `^[a-z][a-z0-9-]*$`).
  - `rejectsModulesWithoutPorts`: a descriptor with an empty port list → `IllegalArgumentException`.
  - `findsById`: `find("fake")` returns the module; `find("nope")` is empty.
- [ ] **Step 2:** `./mvnw -B -pl core test`. Expected: FAIL (types missing).
- [ ] **Step 3:** Implement the records and `ModuleRegistry` (validation in the constructor, `all()` sorted by id).
- [ ] **Step 4:** `./mvnw -B -pl core test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): define the service module contract`.

### Task 3: Project configuration and schema

**Files:**
- Create: `core/src/main/java/io/github/erf88/stackemu/core/config/{ProjectConfig,ServiceSettings,ConfigResult,ConfigError,ConfigLoader,SchemaAssembler}.java`, `core/src/main/resources/stackemu-v1.base.json`
- Test: `core/src/test/java/io/github/erf88/stackemu/core/config/{ConfigLoaderTest,SchemaAssemblerTest}.java`

**Interfaces:**
- Consumes: `ModuleRegistry`, `ServiceModule.configSchema()` (Task 2).
- Produces:
  ```java
  record ProjectConfig(int version, String project, Map<String,ServiceSettings> services, boolean persistence)   // services ordered as in the file
  record ServiceSettings(String serviceId, Optional<String> image, OptionalInt port, JsonNode body)               // body without image/port
  sealed interface ConfigResult { record Loaded(ProjectConfig config) ; record Missing(Path expected) ; record Invalid(List<ConfigError> errors) }
  record ConfigError(String path, String message, OptionalInt line)                                               // path "services.kafka.topics[0].partitions", "" for the document
  final class SchemaAssembler { static JsonNode assemble(ModuleRegistry modules) }
  final class ConfigLoader { ConfigLoader(JsonNode schema); ConfigResult load(Path projectDir) }
  ```
- Base schema: `version` const `1` (required); `project` string, pattern `^[a-z0-9][a-z0-9-]{1,62}$` (required); `services` object, `additionalProperties: false`; `persistence` boolean default `true`; `additionalProperties: false` at the root. Every property has `description` (English) and `x-description-pt-BR`. `SchemaAssembler` adds `services.properties.<id>` = module schema plus `image` (string) and `port` (integer 1024–65535).

- [ ] **Step 1: Write failing tests** in `ConfigLoaderTest` (files written to a `@TempDir`; schema from `SchemaAssembler.assemble(new ModuleRegistry(List.of(new FakeModule("fake",80,18080))))`):
  - `missingFileIsMissing`: empty dir → `Missing` with `expected` ending in `stackemu.yaml`.
  - `ymlExtensionIsRejectedWithHint`: only `stackemu.yml` present → `Invalid` with one error whose message contains `rename it to stackemu.yaml`.
  - `loadsMinimalProject`: `version: 1\nproject: shop\n` → `Loaded`, no services, `persistence` true.
  - `unknownServiceIsInvalid`: `services: { nope: {} }` → error path `services.nope`.
  - `badProjectNameIsInvalid`: `project: Shop!` → error path `project`.
  - `syntaxErrorReportsLine`: a document whose line 3 is indented with a tab → `Invalid`, error `line` = 3. *(Review Focus 4)*
  - `imageAndPortAreLiftedOutOfTheBody`: `services: { fake: { image: "x:1", port: 19000 } }` → `ServiceSettings.image()` = `x:1`, `port()` = 19000, `body()` is `{}`.
  - `crlfFilesLoad`: the minimal document with `\r\n` endings → `Loaded`.
- [ ] **Step 2:** Write `SchemaAssemblerTest.everyPropertyHasBothDescriptions`: walk the assembled schema; every node under `properties` has `description` and `x-description-pt-BR`.
- [ ] **Step 3:** `./mvnw -B -pl core test`. Expected: FAIL.
- [ ] **Step 4:** Implement. YAML via `YAMLMapper` (syntax errors carry `JsonLocation.getLineNr()`); validation via networknt `JsonSchemaFactory.getInstance(VersionFlag.V202012)`; convert validator instance locations (`$.services.kafka`) to dotted paths.
- [ ] **Step 5:** `./mvnw -B -pl core test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(core): load and validate stackemu.yaml`.

### Task 4: Desired state and reconciliation plan

**Files:**
- Create: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/{ContainerRequest,PortBinding,VolumeMount,ManagedContainer,DesiredService,DesiredState,DesiredStateFactory,PortConflictException,Action,Reconciler,Labels}.java`
- Test: `core/src/test/java/io/github/erf88/stackemu/core/orchestration/{DesiredStateFactoryTest,ReconcilerTest}.java`

**Interfaces:**
- Consumes: `ProjectConfig`, `ServiceSettings` (Task 3); `ModuleRegistry`, `ServiceModule` (Task 2).
- Produces:
  ```java
  record PortBinding(String name, int containerPort, String hostIp, int hostPort)
  record VolumeMount(String volume, String containerPath)
  record ContainerRequest(String name, String image, String network, String alias, Map<String,String> env, List<String> command, List<PortBinding> ports, Optional<VolumeMount> volume, Map<String,String> labels)
  record ManagedContainer(String id, String serviceId, String specHash, boolean running)
  record DesiredService(ServiceModule module, ServiceSettings settings, ContainerRequest request, String specHash)
  record DesiredState(String project, String network, List<DesiredService> services)
  final class DesiredStateFactory { DesiredStateFactory(ModuleRegistry modules, String bindAddress, String stackemuVersion); DesiredState from(ProjectConfig config) }  // throws PortConflictException
  sealed interface Action { record Create(DesiredService s); record Replace(ManagedContainer old, DesiredService s); record Adopt(ManagedContainer c, DesiredService s); record Remove(ManagedContainer c) }
  final class Reconciler { static List<Action> plan(DesiredState desired, List<ManagedContainer> actual) }
  final class Labels { static final String PROJECT="dev.stackemu.project", SERVICE="dev.stackemu.service", VERSION="dev.stackemu.version", SPEC_HASH="dev.stackemu.spec-hash"; }
  ```
- Rules: the primary port's host port is `settings.port()` or `defaultHostPort`; other ports keep their defaults. Volume only when `persistence` and `dataPath` present. `specHash` = first 12 hex chars of SHA-256 over the canonical JSON of the request **without** `labels`. Plan order: `Remove` first, then `Replace`/`Create`/`Adopt` in desired order. `Adopt` when same service, same hash, running; `Replace` when hash differs or not running.

- [ ] **Step 1: Write failing tests:**
  - `DesiredStateFactoryTest.namesFollowTheProject`: project `shop`, service `fake` → container `stackemu-shop-fake`, network `stackemu-shop`, alias `fake`, labels contain all four keys.
  - `…portOverrideMovesThePrimaryPort`: `port: 19000` → primary `PortBinding.hostPort` 19000, `hostIp` `127.0.0.1`.
  - `…duplicateHostPortsConflict`: two fake modules both on host port 18080 → `PortConflictException` naming both service ids and 18080.
  - `…noVolumeWithoutPersistence`.
  - `…hashIgnoresLabels`: same request with a different `stackemu.version` → same `specHash`.
  - `ReconcilerTest.createsMissing`, `adoptsRunningUnchanged`, `replacesChanged`, `replacesStopped`, `removesUndeclared`, `removesBeforeCreating`.
- [ ] **Step 2:** `./mvnw -B -pl core test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `./mvnw -B -pl core test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): plan reconciliation from the desired state`.

### Task 5: Orchestrator, states, and events

**Files:**
- Create: `core/src/main/java/io/github/erf88/stackemu/core/runtime/{ContainerRuntime,HealthProbe,RuntimeUnavailableException,ImageUnavailableException,PortInUseException}.java`
- Create: `core/src/main/java/io/github/erf88/stackemu/core/orchestration/{Orchestrator,OrchestratorSettings,ServiceStatus,ServiceState,Failure,FailureCause}.java`
- Create: `core/src/main/java/io/github/erf88/stackemu/core/event/{PlatformEvent,EventSink,Activity,ActivityLog}.java`
- Test: `core/src/test/java/io/github/erf88/stackemu/core/orchestration/OrchestratorTest.java`, `core/src/test/java/io/github/erf88/stackemu/core/testing/{FakeContainerRuntime,FakeHealthProbe,RecordingEventSink}.java`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces:
  ```java
  public interface ContainerRuntime {
    void verifyAvailable();                                      // RuntimeUnavailableException(String detail)
    Optional<String> selfContainerId();                          // empty when not running in a container
    List<ManagedContainer> listManaged(String project);
    void ensureNetwork(String network, Map<String,String> labels);
    void attachSelf(String network);                             // no-op when selfContainerId() is empty
    boolean hasImage(String image);
    void pullImage(String image, IntConsumer percent);           // ImageUnavailableException(String image, String detail)
    String createAndStart(ContainerRequest request);             // PortInUseException(int port)
    void stop(String containerId, Duration timeout);
    void remove(String containerId);
  }
  public interface HealthProbe { boolean isHealthy(HealthCheck check, Endpoint endpoint); }
  enum ServiceStatus { STARTING, READY, DEGRADED, STOPPED, FAILED }
  enum FailureCause { DOCKER_UNAVAILABLE, IMAGE_UNAVAILABLE, PORT_IN_USE, PORT_CONFLICT, UNHEALTHY, PROVISIONING_FAILED }
  record Failure(FailureCause cause, String detail)
  record ServiceState(String serviceId, ServiceStatus status, Optional<Failure> failure, String image, List<ConnectionInfo> connections)
  sealed interface PlatformEvent { record ServiceStateChanged(ServiceState state); record ImagePullProgress(String serviceId, String image, int percent); record ActivityRecorded(Activity activity) }
  interface EventSink { void publish(PlatformEvent event); }
  record Activity(Instant at, Level level, String messageKey, Map<String,String> args) { enum Level { INFO, WARN, ERROR } }
  final class ActivityLog implements EventSink { ActivityLog(EventSink downstream, int capacity); List<Activity> recent(); }   // capacity 200, newest first
  record OrchestratorSettings(boolean keepServices, Duration stopTimeout, Duration pollInterval)                              // defaults false, 10s, 500ms
  public final class Orchestrator {
    Orchestrator(ContainerRuntime runtime, HealthProbe probe, DesiredStateFactory factory, EventSink events, Clock clock, OrchestratorSettings settings)
    CompletableFuture<Void> apply(ProjectConfig config);         // completes when every service is READY, DEGRADED or FAILED
    void stopAll();                                              // reverse of the last desired order; no-op when keepServices
    List<ServiceState> states();
    Optional<String> runtimeProblem();                           // detail of the last RuntimeUnavailableException
  }
  ```
- Behavior: `apply` runs on one dedicated thread (calls are serialized). Internal endpoints use the service alias and container port when `selfContainerId()` is present, else `127.0.0.1` and the host port. External endpoints are always `localhost` + host port. Health is polled every `pollInterval` until `startTimeout`; then `FAILED/UNHEALTHY`. After `READY`, the provisioner runs once; any `failed` entry → `DEGRADED/PROVISIONING_FAILED`. Pull progress events are throttled to one per service per 500 ms. Activity message keys: `activity.serviceReady`, `activity.serviceFailed`, `activity.serviceRemoved`, `activity.provisioningFailed`, `activity.configReloaded`, args `service`, `detail`.

- [ ] **Step 1: Write failing tests** in `OrchestratorTest` (fake runtime, fake probe, fixed clock, `FakeModule`):
  - `startsDeclaredServiceAndBecomesReady`: state goes `STARTING` → `READY`; events contain both `ServiceStateChanged`; provisioner called once.
  - `applyReportsDockerUnavailable`: `verifyAvailable` throws → future completes, `runtimeProblem()` present, every declared service `FAILED/DOCKER_UNAVAILABLE`. *(Review Focus 1)*
  - `missingImageWithoutNetworkFails`: `hasImage` false, `pullImage` throws → `FAILED/IMAGE_UNAVAILABLE`, detail names the image. *(Review Focus 5)*
  - `portInUseFailsOnlyThatService`: two fake services, runtime throws `PortInUseException(18080)` for the first → first `FAILED/PORT_IN_USE` with detail containing `18080` and `port:`; second `READY`. *(Review Focus 3)*
  - `portConflictFailsBeforeTouchingDocker`: duplicated host ports → both `FAILED/PORT_CONFLICT`, no `createAndStart` calls.
  - `unhealthyAfterTimeoutFails`.
  - `provisioningFailureDegrades`.
  - `adoptsExistingContainers`: runtime already lists a running container with the same hash → no `createAndStart`.
  - `stopAllStopsInReverseOrder`; `keepServicesSkipsStop`.
  - `internalEndpointUsesAliasInsideAContainer` / `…usesLocalhostOutside`.
- [ ] **Step 2:** `./mvnw -B -pl core test`. Expected: FAIL.
- [ ] **Step 3:** Implement the fakes in `core/testing`, then the orchestrator.
- [ ] **Step 4:** `./mvnw -B -pl core test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(core): orchestrate services and publish platform events`.

### Task 6: Docker runtime adapter

**Files:**
- Create: `runtime-docker/src/main/java/io/github/erf88/stackemu/runtime/docker/{DockerContainerRuntime,NetworkHealthProbe}.java`
- Test: `runtime-docker/src/test/java/io/github/erf88/stackemu/runtime/docker/{DockerContainerRuntimeIT,NetworkHealthProbeTest}.java`

**Interfaces:**
- Consumes: `ContainerRuntime`, `HealthProbe`, exceptions, `ContainerRequest`, `ManagedContainer`, `Labels` (Tasks 4–5).
- Produces: `DockerContainerRuntime(DockerClient client)` and `static DockerContainerRuntime fromEnvironment()` (docker-java `DefaultDockerClientConfig` + `ApacheDockerHttpClient`, honors `DOCKER_HOST`); `NetworkHealthProbe(HttpClient http)` with 2 s timeouts (HTTP: any status < 500 is healthy; TCP: connect succeeds).
- Mapping: `selfContainerId()` = `HOSTNAME` env when `/.dockerenv` exists and a container with that id prefix exists; "port is already allocated" / "address already in use" in the create/start error → `PortInUseException`; a failed pull → `ImageUnavailableException`; connection refused / permission denied on the socket → `RuntimeUnavailableException` whose detail includes the fix `-v /var/run/docker.sock:/var/run/docker.sock`.

- [ ] **Step 1: Write failing tests:**
  - `NetworkHealthProbeTest` (local `HttpServer` on a free port): `http200IsHealthy`, `http503IsUnhealthy`, `closedPortIsUnhealthy`, `tcpOpenPortIsHealthy`.
  - `DockerContainerRuntimeIT` (`@EnabledIfEnvironmentVariable(named="STACKEMU_DOCKER_TESTS", matches="true")`, project `stackemu-it-<random>`, cleaned up in `@AfterEach` by label): `createsLabeledContainerOnItsNetwork` with `traefik/whoami:v1.10`; `listsOnlyManagedContainersOfTheProject`; `secondBindOfTheSamePortIsPortInUse`; `unknownImageIsImageUnavailable` (`stackemu/does-not-exist:0`); `unreachableDaemonIsRuntimeUnavailable` (client pointed at `tcp://127.0.0.1:1`).
- [ ] **Step 2:** `./mvnw -B -pl runtime-docker -am test` → probe tests FAIL; then with `STACKEMU_DOCKER_TESTS=true` where a daemon is reachable → IT FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same two commands. Expected: PASS.
- [ ] **Step 5: Commit** `feat(runtime-docker): drive containers through the Docker Engine API`.

### Task 7: Platform API, events stream, and lifecycle

**Files:**
- Create: `app/src/main/java/io/github/erf88/stackemu/app/{Platform,PlatformProducer,StackEmuConfig}.java`
- Create: `app/src/main/java/io/github/erf88/stackemu/app/api/{PlatformResource,EventsResource,SchemaResource,PlatformView,ProblemMapper,StackEmuProblem}.java`
- Create: `app/src/main/resources/application.properties`
- Create: `openapi/openapi.json`, `schema/stackemu-v1.json` (generated, committed)
- Test: `app/src/test/java/io/github/erf88/stackemu/app/{PlatformResourceTest,EventsResourceTest,SnapshotTest,TestRuntimeProfile}.java`, `app/src/test/java/io/github/erf88/stackemu/app/testing/SnapshotAssert.java`

**Interfaces:**
- Consumes: `Orchestrator`, `ActivityLog`, `ConfigLoader`, `SchemaAssembler`, `ModuleRegistry`, `DockerContainerRuntime`, `NetworkHealthProbe`.
- Produces:
  - `Platform` (`@ApplicationScoped`): `void reload()` (re-reads `stackemu.yaml`, applies when `Loaded`, records `activity.configReloaded`), `PlatformView view()`, `Multi<PlatformEvent> events()` (broadcast). Starts with `reload()` on `StartupEvent`; calls `orchestrator.stopAll()` on `ShutdownEvent`.
  - `PlatformProducer`: modules from `@All List<ServiceModule>`; runtime from `DockerContainerRuntime.fromEnvironment()`; replaced in tests by `TestRuntimeProfile` (a `QuarkusTestProfile` with `FakeContainerRuntime` and `FakeModule` as alternatives). `core` builds a `test-jar` (maven-jar-plugin `test-jar` goal) so `app` reuses the fakes from `core/testing` with `<type>test-jar</type>`, scope `test`.
  - `PlatformView` is a record with nested records `RuntimeView`, `ConfigView`, `ConfigErrorView`, `ServiceView`, `FailureView`; `connections` reuse `core.module.ConnectionInfo` and `activity` reuses `core.event.Activity`, so the OpenAPI component names (and the generated TypeScript types used in Tasks 10–11) are `PlatformView`, `ServiceView`, `ConnectionInfo`, `Activity`.
  - JSON (camelCase):
    ```
    PlatformView { runtime: { available: boolean, detail: string|null },
                   config: { state: "loaded"|"missing"|"invalid", project: string|null, persistence: boolean|null,
                             errors: [{ path, message, line|null }] },
                   services: [{ id, displayName, color, status: "starting"|"ready"|"degraded"|"stopped"|"failed",
                                failure: { cause, detail }|null, image, connections: [{ key, label, value }] }],
                   activity: [{ at, level, messageKey, args }] }   // newest first, max 50
    ```
  - Routes: `GET /api/v1/platform` → `PlatformView`; `POST /api/v1/platform/reload` → `202` + `PlatformView`; `GET /api/v1/events` → SSE with event names `service-state`, `image-pull`, `activity`; `GET /schema/v1.json` → assembled schema.
  - `ProblemMapper`: `StackEmuProblem(kind, detail)` and unexpected exceptions → problem+json (`type`, `title`, `status`, `detail`), never a stack trace.
  - Properties: `quarkus.http.port=${STACKEMU_PORT:7070}`, `quarkus.http.host=0.0.0.0`, `stackemu.project-dir=${STACKEMU_PROJECT_DIR:/project}`, `stackemu.keep-services=${STACKEMU_KEEP_SERVICES:false}`, `stackemu.bind-address=${STACKEMU_BIND_ADDRESS:127.0.0.1}`, `quarkus.log.level=${STACKEMU_LOG_LEVEL:INFO}`, `quarkus.smallrye-openapi.store-schema-directory=../openapi`.
- `SnapshotAssert.assertMatches(Path committed, String generated)`: fails with "run ./mvnw test -Dstackemu.updateSnapshots=true" when different; rewrites the file when that property is set.

- [ ] **Step 1: Write failing tests:**
  - `PlatformResourceTest.missingConfigIsReported`, `invalidConfigListsErrors` (path `services.nope`), `loadedConfigListsServices` (fake service ends `ready`), `platformReportsRuntimeUnavailable` (fake runtime unavailable → `runtime.available=false`, detail contains `docker.sock`) *(Review Focus 1)*, `reloadRereadsTheConfigFile` (start with no services, write a `fake` service to the temp `stackemu.yaml`, `POST reload`, the service appears) *(Review Focus 2)*, `unknownRouteIsProblemJson`.
  - `EventsResourceTest.streamsServiceStateChanges` (SSE client receives a `service-state` event after reload).
  - `SnapshotTest.schemaFileIsCurrent` (`schema/stackemu-v1.json` vs `SchemaAssembler` output for the production module set — empty in M0) and `openApiFileIsCurrent` (`openapi/openapi.json` vs `/q/openapi?format=json`).
- [ ] **Step 2:** `./mvnw -B -pl app -am test`. Expected: FAIL.
- [ ] **Step 3:** Implement; generate the snapshots with `-Dstackemu.updateSnapshots=true`.
- [ ] **Step 4:** `./mvnw -B -pl app -am test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): expose the platform API and event stream`.

### Task 8: Local request security

**Files:**
- Create: `app/src/main/java/io/github/erf88/stackemu/app/security/LocalRequestFilter.java`
- Test: `app/src/test/java/io/github/erf88/stackemu/app/security/LocalRequestFilterTest.java`

**Interfaces:**
- Consumes: `stackemu.allowed-hosts=${STACKEMU_ALLOWED_HOSTS:localhost,127.0.0.1,[::1]}`.
- Produces: a `@ServerRequestFilter` applied to every route: `Host` (port stripped) not in the list → `403` problem `forbidden`. For `POST`, `PUT`, `PATCH`, `DELETE`: `Content-Type` must be `application/json` (else `415` problem `unsupported`) and `Origin`, when present, must equal `http://<Host header>` (else `403`). A missing `Origin` is allowed (non-browser clients).

- [ ] **Step 1: Write failing tests:** `foreignHostIsForbidden` (`Host: evil.example` on `GET /api/v1/platform` → 403), `localhostWithPortIsAllowed`, `ipv6LoopbackIsAllowed`, `mutationWithFormBodyIsRejected` (415), `mutationFromForeignOriginIsForbidden`, `mutationWithMatchingOriginIsAccepted`, `configuredHostIsAllowed` (test profile sets `stackemu.allowed-hosts=stackemu.test`).
- [ ] **Step 2:** `./mvnw -B -pl app -am test`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command. Expected: PASS.
- [ ] **Step 5: Commit** `feat(app): accept only local requests`.

### Task 9: UI foundation (tokens, themes, languages, API client)

**Files:**
- Create: `ui/` via Vite React-TS template, then `ui/package.json`, `ui/tsconfig.json` (strict, `noUncheckedIndexedAccess`), `ui/biome.json`, `ui/vite.config.ts`, `ui/components.json` (shadcn), `ui/src/main.tsx`, `ui/src/routes/__root.tsx`, `ui/src/routes/index.tsx` (placeholder), `ui/src/styles/{tokens.css,app.css}`, `ui/src/styles/contrast-pairs.ts`, `ui/src/theme/{theme.ts,ThemeProvider.tsx}`, `ui/src/i18n/{index.ts,en.json,pt-BR.json}`, `ui/src/api/{client.ts,schema.d.ts}`
- Modify: `app/pom.xml` (Quinoa: `quarkus.quinoa.ui-dir=../ui`, `build-dir=dist`, `enable-spa-routing=true`; `exec-maven-plugin` runs `npm ci`, `npm run check`, `npm test` in the `test` phase, skipped with `-DskipTests`)
- Test: `ui/src/styles/contrast.test.ts`, `ui/src/theme/theme.test.ts`, `ui/src/i18n/i18n.test.ts`, `ui/src/api/schema.test.ts`

**Interfaces:**
- Produces:
  - scripts: `dev`, `build`, `typecheck`, `check` (`tsc --noEmit && biome check .`), `test` (`vitest run`), `gen:api` (`openapi-typescript ../openapi/openapi.json -o src/api/schema.d.ts`), `storybook`, `build-storybook`.
  - `tokens.css`: CSS variables per role (`--background`, `--surface`, `--border`, `--text`, `--text-muted`, `--accent`, `--accent-foreground`, `--success[-bg]`, `--warning[-bg]`, `--danger[-bg]`, `--service`), light on `:root`, dark on `.dark`; values in OKLCH equal to the hex in Global Constraints; mapped into Tailwind with `@theme inline`. Type scale, spacing, radii, `[data-density="compact"]`.
  - `contrast-pairs.ts`: `export const contrastPairs: { name: string; fg: string; bg: string; min: 4.5 | 3; theme: "light" | "dark" }[]` (literal color strings, same values as the CSS).
  - `theme.ts`: `type ThemeChoice = "system" | "light" | "dark"`; `resolveTheme(choice, prefersDark: boolean): "light" | "dark"`; storage key `stackemu.theme`. `ThemeProvider` toggles `.dark` on `<html>`.
  - i18n: storage key `stackemu.lang`; fallback `en`; `pt-BR` when the browser language starts with `pt`.
  - `client.ts`: `export const api = createClient<paths>({ baseUrl: "/" })` (openapi-fetch).
- Fonts: `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono` imported in `app.css`.

- [ ] **Step 1: Write failing tests:**
  - `contrast.test.ts`: for each pair, `wcagContrast(fg, bg)` (culori) ≥ `min`.
  - `theme.test.ts`: `resolveTheme("system", true)` = `dark`; `("light", true)` = `light`.
  - `i18n.test.ts`: `en.json` and `pt-BR.json` have identical key sets; no empty values.
  - `schema.test.ts`: regenerating to a temp file with `openapi-typescript` equals the committed `schema.d.ts`.
- [ ] **Step 2:** `npm test` in `ui/`. Expected: FAIL.
- [ ] **Step 3:** Implement; run `npx shadcn@latest init` (neutral base, CSS variables) and keep only the files it creates.
- [ ] **Step 4:** `npm run check && npm test` → PASS; `./mvnw -B -pl app -am verify` → PASS and `app/target/quarkus-app` serves the UI at `/`.
- [ ] **Step 5: Commit** `feat(ui): add tokens, themes, languages and the API client`.

### Task 10: Design-system components and Storybook

**Files:**
- Create: `ui/.storybook/{main.ts,preview.tsx}` (theme and language toolbar, a11y addon with `test: "error"`)
- Create: `ui/src/components/shell/{AppShell,ServiceRail}.tsx`, `ui/src/components/status/StatusBadge.tsx`, `ui/src/components/service/ServiceCard.tsx`, `ui/src/components/connection/{ConnectionBlock.tsx,format-connections.ts}`, `ui/src/components/activity/ActivityFeed.tsx`, `ui/src/components/feedback/{EmptyState,ErrorState,CodeBlock}.tsx` and one `*.stories.tsx` per component (states: empty, loading, error, many items, both themes)
- Test: `ui/src/components/connection/format-connections.test.ts`, `ui/src/components/status/StatusBadge.test.tsx`, `ui/src/components/shell/ServiceRail.test.tsx`, `ui/src/components/connection/ConnectionBlock.test.tsx`

**Interfaces:**
- Consumes: API types from `schema.d.ts` (Task 9): `ServiceView`, `ConnectionInfo`, `Activity`.
- Produces:
  - `formatConnections(items: ConnectionInfo[], format: "env" | "properties" | "yaml"): string`
  - `<StatusBadge status={ServiceStatus} />` — icon + translated text + status color; never color alone.
  - `<ServiceRail items={RailItem[]} current={string} />` with `RailItem = { id: string; label: string; href: string; color?: string; status?: ServiceStatus; icon: ComponentType }`; Home first; theme, language and density (`comfortable`/`compact`, storage key `stackemu.density`, sets `data-density` on `<html>`) controls at the bottom; current item has `aria-current="page"` and the service-colored bar.
  - `<AppShell>`, `<ServiceCard service={ServiceView} />`, `<ConnectionBlock connections={ConnectionInfo[]} />` (copy per row; "Copy as .env / application.properties / application.yml"), `<ActivityFeed items={Activity[]} />` (translates `messageKey` with `args`), `<EmptyState title description action? children? />`, `<ErrorState title cause action? />`, `<CodeBlock code language copyLabel />`.

- [ ] **Step 1: Write failing tests:**
  - `format-connections.test.ts` with `[{key:"aws.endpoint",value:"http://localhost:4566"},{key:"kafka.bootstrap-servers",value:"localhost:9092"}]`: env → `"AWS_ENDPOINT=http://localhost:4566\nKAFKA_BOOTSTRAP_SERVERS=localhost:9092"`; properties → `"aws.endpoint=http://localhost:4566\nkafka.bootstrap-servers=localhost:9092"`; yaml → `"aws:\n  endpoint: \"http://localhost:4566\"\nkafka:\n  bootstrap-servers: \"localhost:9092\""` (values always double-quoted, quotes escaped).
  - `StatusBadge.test.tsx`: `failed` renders the translated text and an icon with `aria-hidden`.
  - `ServiceRail.test.tsx`: current item has `aria-current="page"`; every item has an accessible name.
  - `ConnectionBlock.test.tsx`: clicking "Copy as .env" writes the env format to a mocked `navigator.clipboard` and announces "Copied" in a live region.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement with shadcn primitives (`button`, `card`, `dropdown-menu`, `tooltip`, `badge`, `sonner` not needed — use a live region) and lucide icons.
- [ ] **Step 4:** `npm run check && npm test && npm run build-storybook` → PASS, and `npx vitest --project storybook` (Storybook test addon) runs the a11y checks on every story → PASS.
- [ ] **Step 5: Commit** `feat(ui): build the design-system components`.

### Task 11: Overview page

**Files:**
- Create: `ui/src/features/overview/{OverviewPage.tsx,usePlatform.ts,useEventStream.ts}`, `ui/src/routes/index.tsx` (replaces the placeholder), `ui/src/test/{server.ts,handlers.ts}` (MSW)
- Test: `ui/src/features/overview/OverviewPage.test.tsx`, `ui/src/features/overview/useEventStream.test.ts`

**Interfaces:**
- Consumes: `api` (Task 9), components (Task 10), routes from Task 7.
- Produces: `usePlatform()` → TanStack Query `["platform"]` on `GET /api/v1/platform`; `useReload()` mutation on `POST /api/v1/platform/reload` (JSON body `{}`); `useEventStream()` opens `EventSource("/api/v1/events")`, applies `service-state` to the cached `services` (replace by id) and prepends `activity` (cap 50).
- States, in this order of precedence: runtime unavailable → `ErrorState` with the `docker run` fix as `CodeBlock`; config `missing` → `EmptyState` with an example `stackemu.yaml` and "Reload configuration"; config `invalid` → `ErrorState` listing `path`, `message`, `line`; loaded without services → `EmptyState` "No services enabled" with a YAML snippet; loaded with services → header (project, "N of M services ready" badge, "Reload configuration"), `ServiceCard` grid, `ConnectionBlock` with every service's connections, `ActivityFeed`.

- [ ] **Step 1: Write failing tests** (MSW handlers per state): `showsDockerFix`, `showsExampleWhenConfigMissing`, `listsConfigErrors` (shows `services.nope` and `line 3`), `showsNoServicesState`, `showsReadyCount` ("1 of 2 services ready"), `reloadPostsJson` (request has `Content-Type: application/json`), `useEventStream.test.ts` `serviceStateEventUpdatesTheCache` (mock `EventSource`).
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3:** Implement; every visible string through i18n (both JSON files).
- [ ] **Step 4:** `npm run check && npm test` → PASS.
- [ ] **Step 5: Commit** `feat(ui): show the platform overview`.

### Task 12: Service icon registry and license review

**Files:**
- Create: `ui/src/brand/{services.ts,README.md}`, `THIRD_PARTY_NOTICES.md`
- Test: `ui/src/brand/services.test.ts`

**Interfaces:**
- Produces: `type ServiceBrand = { id: string; label: string; color: { light: string; dark: string }; icon: ComponentType<SVGProps<SVGSVGElement>>; source: string; license: string }`; `export const serviceBrands: Record<string, ServiceBrand>` (empty in M0; M1+ modules add entries); `brandFor(id: string): ServiceBrand | undefined`.
- `README.md`: one row per candidate (Apache Kafka, RabbitMQ, WireMock, AWS, Amazon S3, Amazon SQS, Amazon SNS, Amazon DynamoDB) with: source package (Simple Icons / AWS Architecture Icons), license, link to the owner's trademark or icon policy, whether UI use is allowed, and the decision (`use` or `own mark`). Fill it by reading the official pages; a row whose terms are unclear is `own mark`.
- `THIRD_PARTY_NOTICES.md`: Inter (OFL-1.1), JetBrains Mono (OFL-1.1), lucide (ISC), plus each icon actually bundled; the non-affiliation sentence from spec 8.4.

- [ ] **Step 1: Write failing test** `services.test.ts`: every entry has a non-empty `source` and `license`, and both colors pass 3:1 against the light/dark `--surface` tokens.
- [ ] **Step 2:** `npm test`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement the registry, research and fill the README table, write the notices.
- [ ] **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `docs: record service icon sources and licenses`.

### Task 13: Container image and end-to-end tests

**Files:**
- Create: `Dockerfile`, `.dockerignore`, `e2e/package.json`, `e2e/playwright.config.ts`, `e2e/global-setup.ts`, `e2e/global-teardown.ts`, `e2e/fixtures/{missing,invalid,empty}/` (`invalid/stackemu.yaml` declares `services: { nope: {} }`; `empty/stackemu.yaml` is `version: 1\nproject: e2e-empty\n`), `e2e/tests/{overview,security,preferences}.spec.ts`
- Modify: root `pom.xml` (profile `e2e` that runs `npm ci && npx playwright test` in `e2e/` after `package`)

**Interfaces:**
- Consumes: the built `app/target/quarkus-app`.
- Produces: image `FROM eclipse-temurin:25-jre`, `WORKDIR /opt/stackemu`, `COPY app/target/quarkus-app/ ./`, `ENV STACKEMU_PROJECT_DIR=/project`, `EXPOSE 7070`, OCI labels (`org.opencontainers.image.source=https://github.com/ERF88/stackemu`, `…licenses=Apache-2.0`), `ENTRYPOINT ["java","-jar","quarkus-run.jar"]`. Add a `HEALTHCHECK` on `/q/health/live` only if the base image has `curl` or `wget`.
- e2e env: `E2E_DOCKER` (default `docker`; on this machine `wsl.exe -e docker`), `E2E_FIXTURES_HOST_DIR` (fixtures path as the daemon sees it; here `/mnt/c/Users/erf_3/Documents/Projetos/stackemu-platform/e2e/fixtures`). Global setup builds `stackemu:e2e` and starts one container per fixture on `127.0.0.1:17071..17073` with the socket mounted; teardown removes them by label `dev.stackemu.e2e=true`.

- [ ] **Step 1: Write failing tests:**
  - `overview.spec.ts`: `missingProjectShowsTheExample`, `invalidProjectShowsTheErrorPath` (`services.nope`), `emptyProjectShowsNoServices`.
  - `security.spec.ts`: `foreignHostIsForbidden` (request API with `Host: evil.example` → 403).
  - `preferences.spec.ts`: `switchesToPortugueseAndKeepsIt` (reload keeps pt-BR), `switchesToDarkThemeAndKeepsIt`, `switchesToCompactDensityAndKeepsIt`.
- [ ] **Step 2:** `./mvnw -B package -DskipTests && (cd e2e && npm ci && npx playwright test)`. Expected: FAIL.
- [ ] **Step 3:** Implement the Dockerfile and setup.
- [ ] **Step 4:** Same command, then `./mvnw -B verify -Pe2e`. Expected: PASS.
- [ ] **Step 5: Commit** `build: package the image and test it end to end`.

### Task 14: Documentation

**Files:**
- Create: `README.md`, `README.pt-BR.md`, `LICENSE` (Apache-2.0, official text), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1, official text), `SECURITY.md`, `SECURITY.pt-BR.md`, `CONTRIBUTING.md`, `CONTRIBUTING.pt-BR.md`, `CHANGELOG.md` (header only; release-please fills it)
- Create: `docs/en/{getting-started.md,configuration.md}`, `docs/pt-BR/{getting-started.md,configuration.md}`, `docs/architecture.md`, `docs/design-system.md`, `docs/adr/{0001-control-plane-with-docker-socket,0002-java-and-quarkus,0003-react-spa-over-openapi,0004-sse-for-live-data,0005-service-modules,0006-workbench-visual-direction,0007-apache-2-license}.md` (MADR)
- Create: `tools/check-translations.mjs`, `tools/check-translations.test.mjs`
- Test: `app/src/test/java/io/github/erf88/stackemu/app/ConfigurationDocTest.java`

**Interfaces:**
- Consumes: `SchemaAssembler`, `SnapshotAssert` (Task 7).
- Produces:
  - `ConfigurationDocTest.configurationReferenceIsCurrent`: renders the assembled schema into a Markdown table (field path, type, default, description) for `en` (`description`) and `pt-BR` (`x-description-pt-BR`), between `<!-- generated:start -->` and `<!-- generated:end -->` in each `configuration.md`, compared with `SnapshotAssert`.
  - `check-translations.mjs`: exits 1 listing every `docs/en/**` file without a `docs/pt-BR/**` twin and every root pair (`README`, `SECURITY`, `CONTRIBUTING`) missing its `.pt-BR.md`; prints a warning (exit 0) when `git log -1 --format=%ct` of the English file is newer than its translation.
  - Content: README per spec 12 (what it is, the `docker run` command from spec 5.1, supported services table marked "coming in M1–M4", non-affiliation note, links); SECURITY with the Docker-socket threat model and reporting via GitHub private vulnerability reporting; CONTRIBUTING with setup, `./mvnw verify`, `-Pe2e`, Docker-test gating, Conventional Commits, and a "Adding a service" section that describes the `ServiceModule` contract (filled with a worked example in M1); architecture as arc42-lite with the C4 context diagram from spec 6.1; design-system from spec 8 linking to Storybook; each ADR states context, decision, alternatives from spec 4, consequences. Every user doc links to its other-language twin at the top.

- [ ] **Step 1: Write failing tests:** `ConfigurationDocTest`, and `tools/check-translations.test.mjs` (`node --test`): a temp tree missing `docs/pt-BR/x.md` → exit 1 naming it; complete tree → exit 0.
- [ ] **Step 2:** `./mvnw -B -pl app -am test` and `node --test tools/`. Expected: FAIL.
- [ ] **Step 3:** Write the tool and the documents (ask the user before downloading the official LICENSE and Code of Conduct texts).
- [ ] **Step 4:** Same commands plus `node tools/check-translations.mjs`. Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `docs: write the project and user documentation`.

### Task 15: CI, releases, and repository automation

**Files:**
- Create: `.github/workflows/{ci.yml,release.yml}`, `.github/ISSUE_TEMPLATE/{bug.yml,new-service.yml,improvement.yml,config.yml}`, `.github/pull_request_template.md`, `.github/CODEOWNERS` (`* @ERF88`), `renovate.json`, `release-please-config.json`, `.release-please-manifest.json` (`{".":"0.0.0"}`)

**Interfaces:**
- `ci.yml` (push and pull_request): `ubuntu-latest`; setup-java 25 Temurin with Maven cache; setup-node 24; `./mvnw -B verify` with `STACKEMU_DOCKER_TESTS=true`; `node tools/check-translations.mjs`; then `./mvnw -B verify -Pe2e -DskipTests` with `E2E_FIXTURES_HOST_DIR=$GITHUB_WORKSPACE/e2e/fixtures`; upload the Playwright report on failure.
- `release.yml` (push to `main`): `googleapis/release-please-action@v4`; when a release is created: buildx for `linux/amd64,linux/arm64`, push `ghcr.io/erf88/stackemu:<version>`, `:<major>`, `:latest`; SBOM with `anchore/sbom-action`; keyless signing with `sigstore/cosign-installer` + `cosign sign`. Permissions: `contents: write`, `packages: write`, `id-token: write`.
- `renovate.json`: `config:recommended`, group Quarkus, group React/TanStack, `docker:pinDigests` (the service images of M1+ are pinned there too).

- [ ] **Step 1:** Write the files.
- [ ] **Step 2:** Validate: `actionlint` if available (else `wsl.exe -e docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest` after the user's OK to pull it). Expected: no findings.
- [ ] **Step 3:** Run the whole local suite once more: `./mvnw -B verify` (with Docker tests where a daemon is reachable) and `./mvnw -B verify -Pe2e`. Expected: BUILD SUCCESS.
- [ ] **Step 4: Commit** `ci: build, test, and release the image`.
- [ ] **Step 5:** Report to the user: what M0 delivers, the test counts, and that creating/pushing `ERF88/stackemu` and renaming the prototype await their OK.

---

## Deferred on purpose (not M0)

- Command palette (`Ctrl/⌘+K`), `ResourceList`, `LiveTable`, `PayloadEditor`, `ConfirmDialog`: they have no destination until M1/M2 and are built with their first screen.
- OpenAPI diff against the last published release: M0 has no release; the committed-snapshot test guards changes until 1.0.
- External services (`mode: external`): the `ServiceConnection` contract above is the M0 preparation; the feature is 1.1.
