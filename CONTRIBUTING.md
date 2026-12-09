# Contributing

[Português (Brasil)](CONTRIBUTING.pt-BR.md)

Thank you for helping. This guide gets you from clone to a green build, then explains how the
code is organized and how to add a service.

## Set up

You need **Java 25**, **Node 24** and **Docker**. Maven comes with the repository (`./mvnw`).

```bash
git clone https://github.com/ERF88/stackemu.git && cd stackemu
./mvnw verify            # Java and UI: format, lint, type check, unit and component tests
```

| Command | What it runs |
|---|---|
| `./mvnw verify` | Everything that needs no Docker daemon, UI included |
| `./mvnw verify -DskipUi` | Java only, for fast loops |
| `./mvnw spotless:apply` | Formats Java (google-java-format) |
| `cd ui && npm run dev` | The UI on <http://localhost:5173>, proxying the API to `:7070` |
| `cd ui && npm run storybook` | The design system on <http://localhost:6006> |
| `cd ui && npm run test:stories` | Every story in a browser, failing on accessibility violations |
| `./mvnw verify -Pe2e` | Builds the image and runs the Playwright tests in `e2e/` |
| `node tools/check-translations.mjs` | Checks that every user document has its pt-BR twin |

### Tests that need Docker

Tests that talk to a Docker daemon are skipped unless `STACKEMU_DOCKER_TESTS=true`; they use
`DOCKER_HOST` like the Docker CLI. The e2e suite reads `E2E_DOCKER` (the Docker command, default
`docker`) and `E2E_FIXTURES_HOST_DIR` (the fixtures folder as the daemon sees it). With Docker in
WSL and the repository on Windows:

```bash
STACKEMU_DOCKER_TESTS=true DOCKER_HOST=tcp://127.0.0.1:2375 ./mvnw verify   # daemon exposed on localhost
E2E_DOCKER="wsl.exe -e docker" E2E_FIXTURES_HOST_DIR=/mnt/c/path/to/stackemu/e2e/fixtures ./mvnw verify -Pe2e
```

Two things to know when running this from Windows:

- WSL shuts down when no Windows process uses it, taking the daemon and the test containers
  with it. Keep it awake for the whole run, for example with `wsl.exe -e sleep 1800 &` in another
  shell first.
- Git Bash turns `/mnt/c/...` into a Windows path. Exclude only that variable from conversion
  with `MSYS2_ENV_CONV_EXCL='E2E_FIXTURES_HOST_DIR'` before the command above. Do not use
  `MSYS_NO_PATHCONV=1`: it turns off all conversion and breaks `./mvnw`.

### Generated files

`schema/stackemu-v1.json`, `openapi/openapi.json`, `ui/src/api/schema.d.ts` and the tables in
`docs/*/configuration.md` are generated and checked by tests. After changing the API or a
module's configuration, regenerate them:

```bash
./mvnw test -DupdateSnapshots=true
cd ui && npm run gen:api
```

## How the code is organized

| Module | Holds | May depend on |
|---|---|---|
| `core` | Configuration, the `ServiceModule` contract, reconciliation, orchestration, events | Nothing of the others; no framework |
| `runtime-docker` | The Docker Engine adapter and the health probe | `core` |
| `app` | Quarkus: REST API, event stream, local-request security, serves the UI | `core`, `runtime-docker` (the `api` package never reaches Docker) |
| `ui` | React SPA, design system, Storybook | The OpenAPI document |
| `e2e` | Playwright against the built image | The image |

`ArchitectureTest` enforces these rules. See [docs/architecture.md](docs/architecture.md).

## Conventions

- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
  `docs:`, `build:`…); release notes are generated from them.
- **Tests first:** a change comes with the test that fails without it.
- **Every visible UI string** goes through i18n, in `en.json` and `pt-BR.json`.
- **Documentation:** a change to an English user document updates its pt-BR twin in the same pull
  request, or opens an issue labelled `translation`.
- **Decisions** that change the architecture get an ADR in `docs/adr/`.

## Adding a service

A service is one Maven module and one UI folder; the core never names it.

1. Create `services/<id>/` with a class implementing `ServiceModule`:
   - `descriptor()`: id (`^[a-z][a-z0-9-]*$`), display name, color, image, ports (each with a
     default host port), environment, volumes and the health check (HTTP or TCP).
   - `configSchema()`: the JSON Schema of `services.<id>` in `stackemu.yaml`, with `description`
     and `x-description-pt-BR` on every property.
   - `provisioner()`: creates the declared resources, idempotently; reports failures instead of
     throwing.
   - `connections(ServiceConnection)`: what the developer's application needs (endpoint,
     bootstrap servers, URL), as `ConnectionInfo` entries.
2. Make it a CDI bean; the platform discovers every `ServiceModule` on the classpath.
3. Add the UI under `ui/src/services/<id>/` and its mark in `ui/src/brand/services.ts`.
4. Regenerate the schema, the OpenAPI document and the configuration reference.

`services/aws` is a complete worked example: module, provisioner, REST adapter, and UI under
`ui/src/services/aws/`.

## Pull requests

Keep them small and focused, describe the why, and make sure `./mvnw verify` passes. By
contributing you agree to license your work under the Apache License 2.0 and to follow the
[code of conduct](CODE_OF_CONDUCT.md).
