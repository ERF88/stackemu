# StackEmu M4 (WireMock) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship WireMock:
- the service in `stackemu.yaml`, with a mappings folder imported through the admin API;
- the request journal, live, with unmatched requests highlighted and a detail view;
- mocks: list, create, edit (form + JSON), delete, export;
- "create a mock from this request".

**Architecture:**
- A new Maven module, `services/wiremock`, implements `ServiceModule` and follows `services/rabbitmq` layer for layer.
- Everything goes through WireMock's admin API (`/__admin/…`), called with the JDK `HttpClient`.
- A mapping travels as WireMock's own JSON end to end: the backend passes it through, adds StackEmu's metadata, and turns admin errors into problem+json. The UI's form is a view over that JSON.
- The journal is live over SSE, like Kafka's tail: the backend polls the admin journal every second and pushes what is new.
- Core changes in one place: the provisioner also receives the project directory.

**Tech Stack:**
- Java 25, Quarkus 3.40.1, JDK `java.net.http.HttpClient` with Jackson.
- Tests only: Testcontainers `GenericContainer` on the WireMock image (no WireMock Java library).
- React 19, TanStack Router/Query, shadcn/ui, CodeMirror 6 (`PayloadEditor`/`PayloadViewer`), MSW, Storybook, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-stackemu-m4-wiremock-design.md`, which refines `docs/superpowers/specs/2026-12-07-stackemu-platform-design.md` (§5.2–5.3, §6.2, §7 WireMock, §9 screen 4, §13 M4).

## Decisions that depart from the spec's wording (confirm in review)

1. **No mock and unmatched counts on the overview card (design goal 8).**
   - No service card shows counts today (`ServiceCard` shows status, image and failure only), so counts for WireMock alone would need a per-service counts contract in core and the overview, for one service.
   - Instead, the WireMock screens carry them: the "Mocks" group in the side list shows how many mocks exist, and the journal header shows how many requests in the journal went unmatched.
   - A counts contract for every service fits the 1.0 polish, where it can cover all four at once.
2. **The unmatched count is computed in the UI from the live journal rows**, not by a separate endpoint. The journal holds at most 1000 entries, which is also the UI's row cap, so the rows are the whole journal.

## Global Constraints

- **Image:** `wiremock/wiremock:3.13.3-alpine@sha256:4bba8a13dcdbd2e822f204fc3920527655db766e43758f91e5a65a2dbe5fbea2` (the digest Docker Hub lists for `3.13.3-alpine`, 2026-12-15).
- **Port:** `http`: container 8080, default host 8089, published (`new PortSpec("http", 8080, 8089)`). The admin API shares this port, at `/__admin`, so it is reachable on `127.0.0.1:<port>/__admin` like the rest of StackEmu, localhost only.
- **Command (Docker `Cmd`, appended by the image's entrypoint):** exactly `--root-dir=/home/wiremock`, `--max-request-journal-entries=1000`, `--disable-banner`.
- **Data path:** `/home/wiremock` (volume `stackemu-<project>-wiremock` when `persistence: true`).
- **Health:** `HttpCheck("http", "/__admin/health", 60s)`. It answers 200 `{"status":"healthy",…,"version":"3.13.3"}` (verified).
- **Identity and colours:**
  - Service id `wiremock`, display name `WireMock`, descriptor colour `#059669`.
  - Brand colours: light `#059669`, dark `#34d399`.
  - Mark: own mark (no Simple Icons entry), source `StackEmu (own mark)`, licence `Apache-2.0`, as `RabbitMark`.
- **Connection keys:** one, `wiremock.url`, label `Base URL`, value `http://<external host>:<port>` (`http://localhost:8089` by default).
- **yaml:** `services.wiremock.mappings`, optional string: a folder relative to the project directory, holding `mappings/` and `__files/`. It may not be absolute and may not contain a `..` segment (schema pattern, plus a check in the provisioner after normalizing).
- **StackEmu metadata on mappings:** `metadata.stackemu.source = "<path relative to the mappings folder, / separators>"` marks a mapping imported from the folder. Other `metadata` keys are kept.
- **Derived id:** a mapping without `id` in a file gets `UUID.nameUUIDFromBytes(("stackemu-wiremock:" + relativePath + "#" + index).getBytes(UTF_8))` (UUID v3). `relativePath` uses `/` (for example `mappings/orders/create.json`); `index` is the mapping's position in the file's `mappings` array, and a file holding one bare mapping is index 0.
- **Persistent mocks:** every mapping StackEmu creates or updates through its REST API is sent with `"persistent": true`, so WireMock writes it under `--root-dir`. Imported mappings are not persistent; they are imported again on every start.
- **Module layout:**
  - REST lives in the module under `/api/v1/services/wiremock/…`.
  - UI lives in `ui/src/services/wiremock/`; route files only import from it.
  - Package root `io.github.erf88.stackemu.services.wiremock`, with layers `domain`, `application` and `adapter.rest`. `application` is free of `jakarta.ws.rs` and `io.quarkus`.
- **Copy and docs:** every visible UI string goes through i18n in `en.json` and `pt-BR.json`, under a top-level `wiremock` key. Docs ship in en and pt-BR.
- **Storybook:** every new component has a story with empty, loading, error and many-items states where they apply, and passes the a11y addon.
- **Commits:** Conventional Commits, and **no attribution trailers** in commit messages.
- **Docker tests:**
  - Tests that need Docker run only with `STACKEMU_DOCKER_TESTS=true`.
  - They run inside WSL with the proven `eclipse-temurin:25-jdk` command. The Docker daemon is never exposed on TCP.
- **Lean code:** JDK `HttpClient` and Jackson `JsonNode` directly. No WireMock Java library in production, no generated client, no Java model of the mapping format.

## Review Focus

1. **A mapping the form does not understand must survive a round trip through the form.**
   - A mock with `bodyPatterns`, `queryParameters`, request `headers`, `fixedDelayMilliseconds`, `priority`, `scenarioName` or `transformers`, opened in the form, edited (status 200 → 201) and saved, keeps every one of those fields.
   - The form says which parts it does not show and points to the JSON tab.
   - Pinned in Task 8 (`mockForm.test.ts` › `applyKeepsWhatTheFormDoesNotShow`, `toFormListsWhatItDoesNotShow`).
2. **Imported again on restart, a folder never duplicates mocks, and the folder wins.**
   - Two imports of the same folder leave the same number of mocks, with the same ids.
   - A folder mock edited through StackEmu returns to the file's content after the next import.
   - Pinned in Task 3 (`importIsIdempotentAndTheFolderWins`).
3. **Odd files in the mappings folder:** invalid JSON, a mapping WireMock rejects, a nested folder, a `__files` body under a subfolder, a mappings path that escapes the project.
   - Each bad file fails alone, named by its path; good files still import; a nested `__files/sub/a.json` serves at `bodyFileName: "sub/a.json"`; `../x` is refused by the schema and by the provisioner.
   - Pinned in Task 3 (`MappingFolderTest`, `oneBadFileFailsAlone`, `nestedBodyFilesServe`) and Task 2 (`schemaRefusesPathsOutsideTheProject`).
4. **Bodies that are binary or not UTF-8 in the journal.** They must arrive as base64 with a flag and show "binary, N bytes", never as mojibake or a 500. WireMock's `body` field holds a lossy string for these (verified: `"�PNG\u0000�"`), so the backend decides from `bodyAsBase64`.
   - Pinned in Task 5 (`JournalTest.binaryBodiesArriveAsBase64`).
5. **Two requests logged in the same millisecond.** WireMock's `since` is exclusive at millisecond precision (verified), so a naive cursor drops the second request when a poll lands between them.
   - The tail queries `since = cursor − 1 ms` and skips ids it already sent at the cursor's millisecond.
   - Pinned in Task 5 (`JournalTailTest.requestsInTheSameMillisecondAreNotLost`).

---

## Contracts shared by several tasks

### REST API (`/api/v1/services/wiremock`)

| Method and path | Body | Answer |
|---|---|---|
| `GET mocks` | | `MockSummary[]`, sorted by label (name, else `<METHOD> <url>`), case-insensitive |
| `POST mocks` | mapping (JSON object) | 201 mapping as stored; 409 `conflict` "Mock <id> already exists" when the body's `id` exists |
| `GET mocks/{id}` | | mapping |
| `PUT mocks/{id}` | mapping | mapping as stored; the path id wins over the body's |
| `DELETE mocks/{id}` | | 204 |
| `GET mocks/export` | | `{"mappings": [...]}`, `Content-Disposition: attachment; filename="wiremock-mappings.json"`; each mapping without `uuid`, `persistent` and `metadata.stackemu` (and without `metadata` when that leaves it empty) |
| `GET requests/stream` | | SSE: `requests` events carrying `JournalBatch`, then maybe one `failed` |
| `GET requests/{id}` | | `RequestDetails` |
| `DELETE requests` | | 204 (clears the journal) |

The mapping body is typed in OpenAPI as a free-form object (`additionalProperties: true`). The UI types it as `Mapping` in `mockForm.ts` (Task 8).

### Domain records (`…services.wiremock.domain`)

```java
record Content(String text, boolean base64) {}
record Header(String name, String value) {}
record MockSummary(String id, String name /* null when unnamed */, String method /* ANY when absent */,
    String url /* the value of whichever URL field is set, "" when none */,
    String urlKind /* url|urlPath|urlPattern|urlPathPattern|any */, int status /* 200 when absent */,
    boolean fromFolder /* metadata.stackemu.source present */) {}
record RequestSummary(String id, Instant loggedAt, String method, String url, int status,
    boolean matched, String mockId /* only when matched */) {}
record RequestDetails(RequestSummary summary, List<Header> requestHeaders, Content requestBody,
    List<Header> responseHeaders, Content responseBody) {}
record JournalBatch(List<RequestSummary> requests /* oldest first */) {}
record WireMockSettings(String mappings /* null when not declared */) {}   // services.wiremock in stackemu.yaml
```

- `Content` is `null` for an empty body. It is text when `bodyAsBase64` decodes to valid UTF-8 (strict decoder), else `base64: true` with the base64 text.
- Header values that WireMock gives as an array become one `Header` per value, in order.
- `RequestSummary.url` is WireMock's `request.url` (path and query). `status` is `response.status`.

### Admin API calls (verified against 3.13.3)

| Need | Call |
|---|---|
| health | `GET /__admin/health` → 200 |
| list mocks | `GET /__admin/mappings` → `{"mappings":[…],"meta":{"total":n}}` |
| one mock | `GET /__admin/mappings/{id}` (404 when missing, empty body) |
| create | `POST /__admin/mappings` → 201 with the stored mapping (adds `id`, `uuid`) |
| update | `PUT /__admin/mappings/{id}` → 200; 404 when missing |
| delete | `DELETE /__admin/mappings/{id}` → 200 (also removes the persisted file) |
| import | `POST /__admin/mappings/import` `{"mappings":[…],"importOptions":{"duplicatePolicy":"OVERWRITE","deleteAllNotInImport":false}}` → 200 |
| body file | `PUT /__admin/files/{relative path}` with the raw bytes → 200 (subfolders work: `sub/a.json`) |
| journal | `GET /__admin/requests?since=<ISO-8601>&limit=<n>` → `{"requests":[…]}` newest first; `since` is exclusive, millisecond precision |
| one request | `GET /__admin/requests/{id}` (404 when missing) |
| clear | `DELETE /__admin/requests` → 200 |
| invalid mapping | any write answers 422 `{"errors":[{"code":10,"source":{"pointer":"/request/foo"},"title":"Error parsing JSON","detail":"…"}]}` |

A journal entry has `id`, `request` (`url`, `method`, `headers`, `body`, `bodyAsBase64`, `loggedDate` epoch ms, `loggedDateString`), `response` (`status`, `headers`, `body`, `bodyAsBase64`), `wasMatched`, and `stubMapping` (present even when unmatched: use its `id` only when `wasMatched`).

### Problem kinds

The M1 kinds are reused. `WireMockProblems` maps:

| Failure | Problem |
|---|---|
| `AdminException` 404 | `not-found` 404, "Mock <id> does not exist" / "Request <id> is no longer in the journal" (the operation knows which) |
| `AdminException` 422 | `invalid-request` 400, detail `<title> at <pointer>: <detail>` from the first error (`at <pointer>` left out when the pointer is empty) |
| other `AdminException` 4xx | `invalid-request` 400, with the reason |
| `AdminException` 5xx | `service-error` 502, "WireMock request failed: <reason>" |
| `ConnectException`, `HttpTimeoutException` (wrapped in `AdminUnreachable`) | `service-unreachable` 503, "WireMock did not answer in time: …" |

---

### Task 1: Core: the provisioner receives the project directory

**Files:**
- Modify: `core/src/main/java/io/github/erf88/stackemu/core/module/Provisioner.java`, `core/.../config/ProjectConfig.java`, `core/.../config/ConfigLoader.java`, `core/.../orchestration/Orchestrator.java`
- Modify: `AwsProvisioner`, `KafkaProvisioner`, `RabbitProvisioner` (new parameter, unused), `core/src/test/.../testing/FakeModule.java`, and every test that builds a `ProjectConfig` or calls `provision`
- Test: `core/src/test/java/.../config/ConfigLoaderTest.java`, `.../orchestration/OrchestratorTest.java`

**Interfaces:**
- **Produces `Provisioner.provision(ServiceConnection connection, JsonNode settings, Path projectDir)`.** The javadoc says relative paths in `settings` resolve against `projectDir`, the directory that holds `stackemu.yaml`.
- **Produces `ProjectConfig(int version, String project, Map<String, ServiceSettings> services, boolean persistence, Path directory)`**: `directory` is the absolute, normalized project directory `ConfigLoader.load` was given.
- The orchestrator passes the `directory` of the config it is applying.

- [ ] **Step 1: Write the failing tests.**
  - `ConfigLoaderTest.configKnowsItsDirectory`: loading `<tmp>/p` gives `directory()` equal to `<tmp>/p` made absolute and normalized.
  - `OrchestratorTest.provisionerReceivesTheProjectDirectory`: a `FakeModule` whose provisioner records its third argument receives the config's `directory`.
- [ ] **Step 2: Run** `./mvnw -B -pl core test`. Expected: compile FAIL.
- [ ] **Step 3: Implement**, and update the three providers and the tests to the new signature.
- [ ] **Step 4: Run** `./mvnw -B -pl core,runtime-docker,services/aws,services/kafka,services/rabbitmq,app -am test -DskipUi`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(core): give provisioners the project directory`.

### Task 2: `services/wiremock` module: descriptor, schema, connections, admin client

**Files:**
- Create: `services/wiremock/pom.xml` (artifact `stackemu-service-wiremock`; deps and plugins as `services/rabbitmq`, without the RabbitMQ test deps).
- Modify: the root `pom.xml` (module `services/wiremock` before `app`) and `app/pom.xml` (depend on it).
- Create: `services/wiremock/src/main/java/io/github/erf88/stackemu/services/wiremock/application/WireMockModule.java`, `AdminClient.java`, `AdminException.java`, `AdminUnreachable.java`.
- Create: `.../adapter/rest/CurrentWireMock.java`, `WireMockProblems.java`, a placeholder `MockResource.java` with `GET mocks` answering `[]` once the client resolves.
- Create: `services/wiremock/src/main/resources/wiremock.schema.json` and the domain records from "Contracts".
- Test: `services/wiremock/src/test/java/.../application/WireMockModuleTest.java`, `AdminClientTest.java`, `.../adapter/rest/WireMockProblemsTest.java`, `app/src/test/java/io/github/erf88/stackemu/app/WireMockApiTest.java`.

**Interfaces:**
- **Consumes:** `NotReady`, `ProblemTranslator`, `StackEmuProblem` (M1–M3), `Provisioner` (Task 1).
- **Produces `WireMockModule implements ServiceModule`** (`@ApplicationScoped`), with `ID = "wiremock"` and `HTTP = "http"`.
- **Produces `final class AdminClient implements AutoCloseable`:**
  - `static AdminClient connect(Endpoint http)`;
  - `JsonNode get(String path)`, `JsonNode post(String path, JsonNode body)`, `JsonNode put(String path, JsonNode body)`, `void putBytes(String path, byte[] body)`, `void delete(String path)`;
  - paths are relative to `/__admin/`; connect timeout 5 s, request timeout 10 s;
  - a 2xx with an empty body gives `NullNode`;
  - any other status throws `AdminException(int status, String reason, JsonNode body)`; `reason` is the first error's `detail`, else the status line;
  - `ConnectException` and `HttpTimeoutException` are thrown as `AdminUnreachable` (unchecked, with the cause);
  - `static String segment(String name)`: percent-encodes one path segment (the RabbitMQ `ManagementClient.segment` rule); `putBytes` callers encode each segment of a relative path and join with `/`.
- **Produces `@ApplicationScoped CurrentWireMock`:** `AdminClient client()` throws `NotReady.problem("WireMock", state)` while WireMock is not ready; one client cached per endpoint, like `CurrentRabbit`.
- **Produces `@ApplicationScoped WireMockProblems implements ProblemTranslator`**, mapping the table in "Contracts". The `not-found` detail comes from a `NotFound` problem the operations raise (Tasks 4–5); a bare `AdminException` 404 gives "Not found in WireMock: <path>".

- [ ] **Step 1: Write the failing tests.**
  - `WireMockModuleTest.descriptorMatchesTheSpec`: id, name, colour, image with digest, ports `[PortSpec("http", 8080, 8089)]`, env empty, command exactly the three flags in "Global Constraints", data path `/home/wiremock`, `HttpCheck("http", "/__admin/health", 60s)`.
  - `WireMockModuleTest.connectionsGiveTheBaseUrl`: an external `localhost:38089` gives `[ConnectionInfo("wiremock.url", "Base URL", "http://localhost:38089")]`.
  - `WireMockModuleTest.schemaAcceptsTheExampleAndRefusesBadSettings`: the `services.wiremock` section of `examples/wiremock/stackemu.yaml` is valid (create it now with the content in Task 9); `{}` is valid; invalid: `{mappings: ""}`, `{mappings: 3}`, `{stubs: ./x}` (unknown property).
  - `WireMockModuleTest.schemaRefusesPathsOutsideTheProject`: invalid `/abs`, `../up`, `a/../../b`, `..`; valid `./wiremock`, `mocks`, `a/b..c`.
  - `AdminClientTest` (against a JDK `HttpServer` on port 0): `sendsJsonAndReadsJson`, `turnsErrorBodiesIntoAdminException` (a 422 body from "Contracts" gives status 422 and reason = its `detail`), `putBytesSendsRawBytes`, `aClosedPortIsUnreachable`.
  - `WireMockProblemsTest`: one case per row of the table; a non-WireMock error gives empty.
  - `WireMockApiTest.apiAnswersServiceNotReadyWhenWireMockIsNotRunning` (`@QuarkusTest`, no Docker): `GET /api/v1/services/wiremock/mocks` answers 409 `urn:stackemu:problem:service-not-ready` with detail `WireMock is not declared in stackemu.yaml`.
- [ ] **Step 2: Run** `./mvnw -B -pl services/wiremock,app -am test -DskipUi`. Expected: FAIL (classes missing).
- [ ] **Step 3: Implement.**
  - **`wiremock.schema.json`:** `additionalProperties: false`; `mappings`: string, `minLength: 1`, `pattern: "^(?![/\\\\])(?!.*(^|[/\\\\])\\.\\.([/\\\\]|$))"`, with `description` and `x-description-pt-BR`.
  - **`provisioner()`:** a no-op `ProvisionReport` until Task 3.
- [ ] **Step 4: Regenerate.** Run `./mvnw test -DupdateSnapshots=true` (`schema/stackemu-v1.json`, `openapi/openapi.json`, the tables in `docs/*/configuration.md`), then `cd ui && npm run gen:api`.
- [ ] **Step 5: Run** `./mvnw -B verify`. Expected: BUILD SUCCESS, with `ArchitectureTest` covering the `wiremock` slice.
- [ ] **Step 6: Commit** with `feat(wiremock): add the WireMock service module`.

### Task 3: Import the mappings folder

**Files:**
- Create: `services/wiremock/src/main/java/.../application/MappingFolder.java`, `WireMockProvisioner.java`
- Modify: `WireMockModule.java` (return the provisioner)
- Test: `services/wiremock/src/test/java/.../application/MappingFolderTest.java`, `WireMockProvisionerIT.java`, `WireMockModuleIT.java`, `TestWireMock.java` (shared fixture)

**Interfaces:**
- **Consumes:** `AdminClient` (Task 2), `Provisioner` with `projectDir` (Task 1).
- **Produces `MappingFolder`** (pure, no HTTP):
  - `static MappingFolder read(Path projectDir, String mappings)`;
  - `List<MappingFile> files()`, where `record MappingFile(String path, List<ObjectNode> mappings, String error /* null when readable */)`; mappings already carry their derived `id` and `metadata.stackemu.source`;
  - `List<BodyFile> bodies()`, where `record BodyFile(String path /* relative to __files, / separators */, Path file)`;
  - `String problem()`: non-null when the folder is outside the project (`"<mappings>: is outside the project directory"`) or missing (`"<mappings>: folder not found"`); then both lists are empty.
- **Produces `WireMockProvisioner implements Provisioner`:**
  - no `mappings` declared → empty report;
  - `problem()` → one `failed` entry with it;
  - uploads every body file first (`putBytes("files/<encoded path>")`), each failure `"__files/<path>: <reason>"` in `failed`;
  - then imports each readable mapping file with its own `mappings/import` call (OVERWRITE, `deleteAllNotInImport: false`), so a rejected file fails alone: `"mappings/<path>: <reason>"`; an unreadable file fails with `"mappings/<path>: not valid JSON"`;
  - `created` lists `mappings/<path>` for each imported file.
- **Produces (test fixture):** `TestWireMock.start()` returns a started `GenericContainer` on the module's image and command, port 8080 exposed, waiting on `/__admin/health`; `TestWireMock.http(container)` returns the `Endpoint`. ITs use `@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")`.

Reading rules:
- Files: every regular `*.json` file under `<folder>/mappings`, recursively, sorted by relative path. A file whose root object has a `mappings` array contributes each element; any other object is one mapping (index 0); anything else is unreadable.
- Body files: every regular file under `<folder>/__files`, recursively.
- A missing `mappings/` or `__files/` subfolder is not an error.

- [ ] **Step 1: Write the failing tests.**
  - `MappingFolderTest` (on a `@TempDir` project):
    - `readsSingleAndArrayFilesRecursively` (`mappings/a.json` with one bare mapping, `mappings/sub/b.json` with `{"mappings":[m1,m2]}` → three mappings, `sub/b.json` paths with `/`);
    - `derivesStableIdsOnlyWhenMissing` (the id of `sub/b.json#1` equals `UUID.nameUUIDFromBytes("stackemu-wiremock:mappings/sub/b.json#1"…)`; a mapping with its own `id` keeps it);
    - `marksTheSourceAndKeepsOtherMetadata` (`metadata: {team: x}` becomes `{team: x, stackemu: {source: "mappings/a.json"}}`);
    - `anInvalidFileIsReportedNotThrown`;
    - `refusesAFolderOutsideTheProject` (`../x`, and a symlink-free absolute path elsewhere) and `reportsAMissingFolder`;
    - `listsBodyFilesWithRelativePaths` (`__files/sub/a.json` → `sub/a.json`).
  - `WireMockProvisionerIT.importsMappingsAndBodyFiles`: the example folder imports; `GET http://<container>/hello` answers the body of `__files/hello.json`.
  - `WireMockProvisionerIT.importIsIdempotentAndTheFolderWins`: import twice → same mock count and ids; then `PUT` one imported mock with status 500 through `AdminClient`, import again → it answers the file's status again.
  - `WireMockProvisionerIT.oneBadFileFailsAlone`: a file with `"request": {"foo": 1}` puts one `failed` entry starting with `mappings/bad.json: `, while the other file is in `created` and serves.
  - `WireMockProvisionerIT.nestedBodyFilesServe` (`bodyFileName: "sub/a.json"`).
  - `WireMockModuleIT.mocksCreatedPersistentlySurviveANewContainerOnTheSameVolume`: two containers in turn, with the same named volume on `/home/wiremock`; a mapping `POST`ed with `"persistent": true` in the first is served by the second.
- [ ] **Step 2: Run** `MappingFolderTest` with Maven on Windows and the ITs inside WSL. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them again. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(wiremock): import the declared mappings folder`.

### Task 4: Mocks over REST

**Files:**
- Create: `services/wiremock/src/main/java/.../application/MockOperations.java`
- Modify: `.../adapter/rest/MockResource.java` (replaces the placeholder)
- Test: `services/wiremock/src/test/java/.../application/MockOperationsTest.java`, `MockOperationsIT.java`, `app/src/test/java/.../WireMockApiTest.java` (extend)

**Interfaces:**
- **Consumes:** `CurrentWireMock.client()`, `AdminClient`, `MockSummary`.
- **Produces `MockOperations`** (static methods taking the `AdminClient` first):
  - `List<MockSummary> list(AdminClient c)`;
  - `ObjectNode get(AdminClient c, String id)`;
  - `ObjectNode create(AdminClient c, ObjectNode mapping)`;
  - `ObjectNode update(AdminClient c, String id, ObjectNode mapping)`;
  - `void delete(AdminClient c, String id)`;
  - `ObjectNode export(AdminClient c)`;
  - `static MockSummary summarize(JsonNode mapping)` and `static ObjectNode forExport(JsonNode mapping)`, pure.
- **Produces:** the `mocks` routes in "Contracts".

Behaviour:
- `create` and `update` set `"persistent": true` before sending. `update` sets `id` to the path id.
- `create` with an `id` that exists → `conflict`. Missing on `get`/`update`/`delete` → `not-found` "Mock <id> does not exist".
- The body must be a JSON object; anything else → 400 `invalid-request` "A mock must be a JSON object".

- [ ] **Step 1: Write the failing tests.**
  - `MockOperationsTest.summarizesEachUrlKind` (four URL fields, and none → `any`/`""`), `defaultsMethodAndStatus`, `fromFolderFollowsTheMetadata`, `exportDropsStackEmuFields` (no `uuid`, `persistent`, `metadata.stackemu`; `metadata.team` kept; empty `metadata` removed).
  - `MockOperationsIT.createReadUpdateDelete` (the update keeps fields the body carries, such as `bodyPatterns`), `createWithAnExistingIdConflicts`, `aRejectedMappingIsAnInvalidRequest` (422 → `AdminException` that `WireMockProblems` turns into 400 with `Error parsing JSON at /request/foo: …`), `missingMocksAreNotFound`, `exportListsEveryMock`.
  - `WireMockApiTest.mockRoutesExist`: `GET mocks/export`, `GET`/`PUT`/`DELETE mocks/<uuid>` answer 409 `service-not-ready`, not 404 or 405.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `./mvnw -B -pl services/wiremock,app -am test -DskipUi` and the ITs. Expected: PASS.
- [ ] **Step 5: Regenerate** `openapi/openapi.json` and the UI types.
- [ ] **Step 6: Commit** with `feat(wiremock): manage mocks and export them`.

### Task 5: The request journal: detail, clear, live stream

**Files:**
- Create: `services/wiremock/src/main/java/.../application/Journal.java`, `JournalTail.java`
- Create: `.../adapter/rest/RequestResource.java`, `RequestStreamResource.java`
- Test: `services/wiremock/src/test/java/.../application/JournalTest.java`, `JournalTailTest.java`, `JournalIT.java`, `app/src/test/java/.../WireMockApiTest.java` (extend)

**Interfaces:**
- **Consumes:** `AdminClient`, `CurrentWireMock`, the domain records.
- **Produces `Journal`:**
  - `static RequestSummary summarize(JsonNode entry)`, `static RequestDetails details(JsonNode entry)`, `static Content content(JsonNode message)`, pure;
  - `static RequestDetails get(AdminClient c, String id)` (missing → `not-found` "Request <id> is no longer in the journal");
  - `static void clear(AdminClient c)`.
- **Produces `final class JournalTail`:** `JournalTail(Supplier<AdminClient> client)`; `List<RequestSummary> poll()` returns the entries not yet returned, oldest first. The first poll returns the whole journal.
  - Cursor: the newest `loggedDate` seen, plus the ids seen at that millisecond.
  - Each poll after the first calls `requests?since=<cursor − 1 ms, ISO-8601 UTC with ms>` and drops ids already seen at the cursor's millisecond.
  - A journal that was cleared or a WireMock that restarted needs no special case: new entries are logged later than the cursor.
- **Produces `RequestStreamResource`** (`GET requests/stream`), shaped like Kafka's `MessageStreamResource`: it checks readiness before answering (so not-ready is plain problem+json), then a virtual thread polls `JournalTail` every 1 s and sends a `requests` event with a `JournalBatch` when the batch is not empty, a `keep-alive` comment every 15 s while quiet, and one `failed` event with the problem when a poll fails, which ends the stream.
- **Produces `RequestResource`:** `GET requests/{id}`, `DELETE requests`.

- [ ] **Step 1: Write the failing tests.**
  - `JournalTest` (from entries recorded in "Contracts"): `summarizesAMatchedRequest` (mockId set), `anUnmatchedRequestHasNoMockId` (its `stubMapping` present, `mockId` null), `binaryBodiesArriveAsBase64` (`bodyAsBase64` `iVBORwD/` → `base64: true`), `textBodiesArriveAsText`, `emptyBodiesAreNull`, `arrayHeaderValuesBecomeOneHeaderEach`.
  - `JournalTailTest` (with a stub `AdminClient` over a JDK `HttpServer`): `firstPollReturnsTheJournalOldestFirst`, `laterPollsReturnOnlyNewEntries`, `requestsInTheSameMillisecondAreNotLost` (entries A and B share `loggedDate`; the first poll sees only A; the second sees B once; the query string carries `since` one millisecond before A).
  - `JournalIT.liveRequestsReachTheTail` (one matched, one unmatched, a binary body), `getAndClear`.
  - `WireMockApiTest.journalRoutesExist`: `GET requests/stream`, `GET requests/<uuid>`, `DELETE requests` answer 409 `service-not-ready`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the unit tests with Maven and the IT inside WSL. Expected: PASS.
- [ ] **Step 5: Regenerate** `openapi/openapi.json` and the UI types.
- [ ] **Step 6: Commit** with `feat(wiremock): stream the request journal live`.

### Task 6: WireMock in the rail, its layout and API hooks

**Files:**
- Create: `ui/src/services/wiremock/WireMockMark.tsx`, `WireMockMark.stories.tsx`, `api.ts`, `api.test.ts`, `mocks.ts`, `WireMockLayout.tsx`, `WireMockLayout.test.tsx`
- Create: `ui/src/routes/services.wiremock.tsx`
- Modify: `ui/src/services/manifest.ts`, `ui/src/brand/services.ts`, `ui/src/brand/README.md`, `ui/src/i18n/en.json`, `ui/src/i18n/pt-BR.json`

**Interfaces:**
- **Consumes:** `ServiceLayout`, `resourcePath` (M3 polish); the generated API types (Tasks 2–5).
- **Produces in the manifest and brand:** `serviceManifest.wiremock = { path: "/services/wiremock" }`; `serviceBrands.wiremock` with the values in "Global Constraints".
- **Produces in `api.ts`:**
  - `wiremockKeys` (`mocks`, `mock(id)`, `request(id)`);
  - `useMocks()` (`refetchInterval` 5000), `useMock(id)`, `useRequest(id)`;
  - `useCreateMock()`, `useUpdateMock(id)`, `useDeleteMock()`, `useClearJournal()`;
  - `mockPath(id)`, `requestPath(id)`, `newMockPath(fromRequest?: string)` (`/services/wiremock/mocks/new` with search `from`);
  - `EXPORT_URL = "/api/v1/services/wiremock/mocks/export"`;
  - `mockLabel(s: MockSummary): string`: the name, else `` `${method} ${url}` ``.
- **Produces:** `wiremockHandlers` and `wiremockFixtures` for MSW, used by Tasks 7–8; the fixtures include a mock from the folder, an unnamed mock, and a journal with a matched, an unmatched and a binary request.

Layout:
- One group, **Mocks**: items link to `mockPath(id)`, labelled by `mockLabel`, badge = status; the group label carries the count ("Mocks (3)"); `create` = "Create mock", navigating to `newMockPath()`.
- The page header has "Requests" (link to `/services/wiremock`) and "Export" (an `<a download>` to `EXPORT_URL`).

- [ ] **Step 1: Write the failing tests.**
  - `WireMockLayout.test.tsx`: `listsMocksByLabelWithStatus`, `createMockNavigatesToTheNewMockPath` (the router location becomes `/services/wiremock/mocks/new`; the page itself comes in Task 8), `exportLinksTheDownload`, `showsTheNotReadyStateWithTheCause`.
  - `api.test.ts`: `mockLabelPrefersTheName`, `pathsEncodeIds`.
  - `brand/services.test.ts`: the contrast test covers WireMock's two colours.
  - `ServiceRail.test.tsx` › `showsWireMockWhenItRuns`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Add the `wiremock.*` keys in both locales.
- [ ] **Step 4: Run** `npm run check`, `npm run typecheck`, `npm test -- --run`, `npm run test:stories`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): register WireMock in the rail with its mocks`.

### Task 7: Journal page and request detail

**Files:**
- Create: `ui/src/services/wiremock/journal/JournalPage.tsx`, `useJournalStream.ts`, `RequestPage.tsx`, with stories
- Create: `ui/src/routes/services.wiremock.index.tsx`, `ui/src/routes/services.wiremock.requests.$request.tsx`
- Test: `ui/src/services/wiremock/journal/JournalPage.test.tsx`, `useJournalStream.test.ts`, `RequestPage.test.tsx`

**Interfaces:**
- **Consumes:** `LiveTable`, `PayloadViewer`, `ConfirmDialog`, `toProblem` (M2, polish), `api.ts` (Task 6).
- **Produces `useJournalStream(paused: boolean)`**, modelled on `useTopicStream`: `{ rows: RequestSummary[] /* newest first, at most 1000 */, received: number, state: "connecting" | "live" | "stopped", error?: string, reset(): void }`. A refused stream reports the problem's text (`refusal` + `toProblem`), and so does a `failed` event.

Behaviour:
- **Journal (index route):** `LiveTable` with time (local, with seconds), method, URL, status, and "Matched"/"No match". Unmatched rows are highlighted (a warning tint and an icon with an accessible label, not colour alone).
  - Header: "<n> without a match" (from the rows), a switch "Only unmatched", Pause (`LiveTable`'s), and "Clear journal" (simple `ConfirmDialog`), which calls `DELETE requests` and `reset()`.
  - Each row links to `requestPath(id)`; unmatched rows also have "Create mock" → `newMockPath(id)`.
  - Empty: "No requests yet. Point your application at <base URL>", with the base URL from the connection info.
- **Request page:** summary line (method, URL, status, time), "Matched by <mock label>" linking to `mockPath(mockId)` when matched, else "No mock matched" with "Create mock from this request".
  - Two sections, Request and Response: headers as a key/value list, body with `PayloadViewer` (JSON formatted when it parses), "binary, <n> bytes" for base64.
  - A request no longer in the journal shows the standard not-found state.

- [ ] **Step 1: Write the failing tests.**
  - `useJournalStream.test.ts`: `addsBatchesNewestFirst`, `capsAtAThousandRows`, `reportsARefusalWithItsProblem`, `resetEmptiesTheRows`.
  - `JournalPage.test.tsx`: `highlightsUnmatchedRequests` (accessible label present), `filtersToUnmatched`, `countsUnmatched`, `clearsAfterConfirming` (MSW receives `DELETE requests`), `unmatchedRowsOfferToCreateAMock`.
  - `RequestPage.test.tsx`: `showsBothSidesWithFormattedJson`, `linksTheMockThatMatched`, `marksBinaryBodies`, `aGoneRequestIsNotFound`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI checks. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): show the WireMock journal live with request details`.

### Task 8: Mock editor: form and JSON, create from a request, delete

**Files:**
- Create: `ui/src/services/wiremock/mocks/mockForm.ts`, `mockForm.test.ts`, `MockEditor.tsx`, `MockPage.tsx`, `NewMockPage.tsx`, with stories
- Create: `ui/src/routes/services.wiremock.mocks.$mock.tsx`, `ui/src/routes/services.wiremock.mocks.new.tsx` (search `from?: string`)
- Test: `ui/src/services/wiremock/mocks/MockPage.test.tsx`, `NewMockPage.test.tsx`

**Interfaces:**
- **Produces in `mockForm.ts`** (pure):
  - `type Mapping = Record<string, unknown>`;
  - `type UrlKind = "url" | "urlPath" | "urlPattern" | "urlPathPattern"`;
  - `type MockForm = { name: string; method: string; urlKind: UrlKind; url: string; status: number; headers: { name: string; value: string }[]; body: string }`;
  - `toForm(m: Mapping): { form: MockForm; hidden: string[] }`: `hidden` lists the JSON paths the form does not show (for example `request.bodyPatterns`, `response.fixedDelayMilliseconds`, `priority`), empty when the form shows everything;
  - `applyForm(m: Mapping, f: MockForm): Mapping`: returns a copy where only the form's fields changed; the other URL fields are removed when `urlKind` changes; a body that parses as JSON goes to `response.jsonBody` (removing `response.body`), other text to `response.body` (removing `response.jsonBody`), an empty body removes both; empty name removes `name`;
  - `fromRequest(r: RequestDetails): Mapping`: `{ request: { method, url: <the request's url> }, response: { status: 200 } }`;
  - `bodyLocked(m: Mapping): boolean`: true when the response uses `bodyFileName` or `base64Body` (the form's body field is then read-only, with a hint to use the JSON tab).
- **Produces `MockEditor(props: { initial: Mapping; onSave: (m: Mapping) => void; saving: boolean; error?: unknown })`:** tabs "Form" and "JSON" over one `Mapping` state. Switching to JSON shows `applyForm(current, form)` pretty-printed; switching back parses the JSON (invalid JSON keeps you on the JSON tab with an error) and runs `toForm`. When `hidden` is not empty, the form shows "This mock also uses <paths>. Edit them in the JSON tab". Methods offered: `ANY`, `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`.

Behaviour:
- **Mock page:** header with the label, "From the project folder" badge when `metadata.stackemu.source` is set, and Delete (simple `ConfirmDialog`). For folder mocks, a notice above the editor: "This mock comes from <source> in the project folder. Edits last until StackEmu restarts; export to keep them". Save calls `PUT`.
- **New mock page:** with `from`, loads the request and starts from `fromRequest`; without, starts from `{ request: { method: "GET", urlPath: "/" }, response: { status: 200 } }`. Save calls `POST` and navigates to the created mock (polish rule).
- Errors show with `MutationError` (the 422 detail names the JSON pointer).

- [ ] **Step 1: Write the failing tests.**
  - `mockForm.test.ts`:
    - `toFormReadsTheCommonFields` (each URL kind; `jsonBody` shown pretty-printed);
    - `toFormListsWhatItDoesNotShow` (`request.bodyPatterns`, `request.queryParameters`, `request.headers`, `response.fixedDelayMilliseconds`, `priority`, `scenarioName`, `response.transformers`);
    - `applyKeepsWhatTheFormDoesNotShow` (all of the above survive a status edit, byte for byte after `JSON.stringify`);
    - `applySwitchesTheUrlField`, `applyChoosesJsonBodyOrBody`, `fromRequestUsesTheExactUrl` (`/nope?q=1`), `bodyIsLockedForBodyFiles`.
  - `MockPage.test.tsx`: `editsStatusThroughTheFormAndSaves` (MSW receives the mapping with `status` 201 and the unknown fields), `jsonEditsShowInTheForm`, `invalidJsonStaysOnTheJsonTab`, `warnsThatFolderMocksAreReimported`, `deleteConfirmsAndLeaves`, `showsTheAdminErrorDetail`.
  - `NewMockPage.test.tsx`: `prefillsFromTheRequest`, `createsAndOpensTheNewMock`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the UI checks and `node ../tools/check-translations.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** with `feat(ui): edit WireMock mocks with a form and JSON`.

### Task 9: Example, docs and end-to-end tests

**Files:**
- Create: `examples/wiremock/stackemu.yaml`, `examples/wiremock/wiremock/mappings/hello.json`, `examples/wiremock/wiremock/__files/hello.json` (finalize the Task 2 version)
- Create: `e2e/fixtures/wiremock/` (same content, `project: e2e-wiremock`, `port: 38089`), `e2e/tests/wiremock.spec.ts`
- Modify: `e2e/stacks.ts` (`wiremock: { fixture: "wiremock", url: "http://localhost:17078" }`, `e2e-wiremock` in `PROJECTS`)
- Create: `docs/en/services/wiremock.md`, `docs/pt-BR/services/wiremock.md`
- Modify: `README.md`, `README.pt-BR.md` (WireMock row: "available"), `docs/en/getting-started.md`, `docs/pt-BR/getting-started.md` (link the WireMock page), `ui/src/testing/fixtures.ts` (image `wiremock/wiremock:3.13.3-alpine`)

Example content:
```yaml
version: 1
project: shop
services:
  wiremock:
    mappings: ./wiremock
```
`mappings/hello.json`: `{"name": "Hello", "request": {"method": "GET", "urlPath": "/hello"}, "response": {"status": 200, "headers": {"Content-Type": "application/json"}, "bodyFileName": "hello.json"}}` (no `id`, to exercise the derived one); `__files/hello.json`: `{"message": "Hello from WireMock"}`.

- [ ] **Step 1: Write the e2e tests** against the built image with the `wiremock` fixture.
  - `the declared folder is imported`: the side list shows "Hello" with a "From the project folder" badge; `GET http://localhost:38089/hello` answers the file's JSON; the overview's connection block shows `http://localhost:38089`.
  - `requests appear live and unmatched ones stand out`: with the journal open, `GET /hello` and `GET /missing?x=1` from the test appear without a reload; `/missing?x=1` is marked "No match", and "Only unmatched" leaves only it.
  - `a mock created from an unmatched request answers it`: "Create mock" on `/missing?x=1` opens the form with `GET` and URL `/missing?x=1`; set status 201 and body `{"ok":true}`, save; the page is the new mock; `GET /missing?x=1` now answers 201 with that body, and the journal shows it as matched with a link to the mock.
  - `editing through the form keeps the JSON-only fields`: on the created mock, add `"fixedDelayMilliseconds": 10` in the JSON tab, change status to 202 in the form, save; reload; the JSON still has the delay and the status is 202.
  - `export downloads every mock and delete removes one`: the download is `wiremock-mappings.json` with both mocks; deleting the created mock removes it from the list and `GET /missing?x=1` answers 404 again.
- [ ] **Step 2: Run** the e2e suite with the proven WSL command (`MSYS2_ENV_CONV_EXCL`, `E2E_DOCKER="wsl.exe -e docker"`, `E2E_FIXTURES_HOST_DIR=…/e2e/fixtures`). Expected: every test PASSES, the 25 existing ones included. If any fail, debug them before you continue.
- [ ] **Step 3: Write `services/wiremock.md`** in en and pt-BR.
  - Cover:
    - what is supported (design goals);
    - the yaml section and the folder layout (`mappings/`, `__files/`), with the example;
    - "the folder is the seed, the console the workbench": folder mocks are imported on every start and win over console edits; export to keep edits;
    - the two addresses: `http://localhost:<port>` from the host, and `http://wiremock:8080` from a container on `stackemu-<project>`, with the `docker run --network` line;
    - the admin API at `/__admin` on the same port;
    - persistence: console mocks survive restarts with `persistence: true`.
  - Known limitations: no record/playback, no near misses, scenarios and webhooks only through the JSON tab, the journal keeps the last 1000 requests, nothing is written back to the project folder.
- [ ] **Step 4: Run** `node tools/check-translations.mjs` and `./mvnw -B verify`. Expected: success.
- [ ] **Step 5: Commit** with `docs(wiremock): document the WireMock module and cover it end to end`.

---

## Out of scope (cut on purpose)

- Record/playback (after 1.0, per the spec).
- Near misses and matching diffs.
- Scenarios and webhooks as their own screens (editable in the JSON tab).
- Writing back to the project folder.
- Counts on the overview card (see "Decisions").
- HTTPS (port 8443) and WireMock extensions.
- External mode (1.1).
