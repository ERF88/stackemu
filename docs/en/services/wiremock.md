# WireMock

[Português (Brasil)](../../pt-BR/services/wiremock.md)

StackEmu runs WireMock from the official `wiremock/wiremock` image to stand in for the HTTP APIs
your application calls. It imports the mocks you keep in your project, shows every request WireMock
receives, live, and lets you create, edit, delete and export mocks from the console.

## Configure

```yaml
version: 1
project: shop
services:
  wiremock:
    mappings: ./wiremock
```

`mappings` is optional. It is a folder relative to the project directory (not absolute and without
`..` segments) that holds WireMock's usual layout:

```text
wiremock/
  mappings/
    hello.json          # one mapping, or {"mappings": [...]}
    orders/create.json  # subfolders are read too
  __files/
    hello.json          # bodies that mappings point to with "bodyFileName"
```

A mapping that points to a body file:

```json
{
  "name": "Hello",
  "request": { "method": "GET", "urlPath": "/hello" },
  "response": { "status": 200, "headers": { "Content-Type": "application/json" }, "bodyFileName": "hello.json" }
}
```

A mapping without an `id` gets a stable one derived from its file and position, so importing the
same folder again never duplicates it. A file that is not valid JSON, or a mapping WireMock rejects,
is reported with its path and the service shows as degraded; the other files are still imported.
Every field is in the [configuration reference](../configuration.md).

## The folder is the seed, the console the workbench

- Mocks from the folder are imported on every start, and the folder
  wins: an edit made in the console to a mock from the folder lasts until the next import. Those
  mocks carry a "From the project folder" badge.
- Mocks you create in the console are kept by WireMock and survive restarts while `persistence` is
  on (the default), in the volume `stackemu-<project>-wiremock`.
- StackEmu never writes to your project folder. To keep what you built in the console, use
  **Export** and put the downloaded `wiremock-mappings.json` in the `mappings/` folder. The export
  leaves out StackEmu's own bookkeeping, so it is plain WireMock JSON.

## What the console does

- **Requests:** every request WireMock received, live, with time, method, URL, status and whether a
  mock matched. Unmatched requests are highlighted and counted, and **Only unmatched** leaves just
  those. You can pause the stream and clear the journal. A request opens to its headers and body,
  and the response WireMock sent, and links to the mock that answered. Binary bodies show as
  "binary, N bytes".
- **Create mock from this request:** from an unmatched request, opens the form with its method and
  URL filled in.
- **Mocks:** the list, with the status each answers; create, edit and delete. The form covers name,
  method, URL (exact, path, or regex), response status, headers and body. Everything else in a
  mapping (body patterns, query parameters, request headers, delays, priority, scenarios,
  transformers) is kept untouched when you save from the form, and the form says which parts it
  does not show. Edit them in the **JSON** tab.
- **Export:** downloads every mock as WireMock JSON.

## Connect your application

| From | Address |
|---|---|
| Your machine (an application in the IDE, a test, the CLI) | `http://localhost:8089` |
| A container on the project's network, `stackemu-<project>` | `http://wiremock:8080` |

The host port follows `port:` under `wiremock`. The console lists it on the overview as
`wiremock.url`.

An application running in a container joins the project's network and uses the internal address:

```bash
docker run --network stackemu-shop -e PAYMENTS_URL=http://wiremock:8080 my-app
```

WireMock's admin API is on the same port, at `/__admin`, for example
`http://localhost:8089/__admin/mappings`. It is published on `127.0.0.1` only, like the rest of
StackEmu.

## Limitations

- No record and playback, and no near-miss or matching-diff views.
- Scenarios and webhooks can only be edited in the JSON tab.
- The journal keeps the last 1000 requests.
- Nothing is written back to the project folder; use Export.
- HTTPS (port 8443) and WireMock extensions are not supported.
