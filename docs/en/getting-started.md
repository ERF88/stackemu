# Getting started

[Português (Brasil)](../pt-BR/getting-started.md)

## 1. Run StackEmu

You need Docker (Docker Desktop, Docker Engine on Linux, or Docker in WSL2). In your project
folder:

```bash
docker run --rm --name stackemu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD":/project:ro \
  -p 127.0.0.1:7070:7070 \
  --stop-timeout 30 \
  ghcr.io/erf88/stackemu:1
```

Open <http://localhost:7070>. What each option does:

| Option | Why |
|---|---|
| `-v /var/run/docker.sock:…` | Lets StackEmu start the services next to itself ([security](../../SECURITY.md)) |
| `-v "$PWD":/project:ro` | Lets StackEmu read your `stackemu.yaml`; read-only is enough |
| `-p 127.0.0.1:7070:7070` | The console, reachable from your machine only |
| `--stop-timeout 30` | StackEmu stops your services before it exits, so Docker must wait for it (`stop_grace_period: 30s` in Compose) |

If you prefer Compose:

```yaml
# compose.yaml
services:
  stackemu:
    image: ghcr.io/erf88/stackemu:1
    ports: ["127.0.0.1:7070:7070"]
    stop_grace_period: 30s
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - .:/project:ro
```

## 2. Describe your project

Create `stackemu.yaml` next to your code:

```yaml
version: 1
project: shop
services:
  aws:
    s3:
      buckets: [uploads]
```

Then press **Reload configuration** in the console. StackEmu starts what you declared, waits until
each service is healthy, creates the resources, and lists the connection details. Every field is
described in the [configuration reference](configuration.md).

The services are described in [AWS](services/aws.md), [Kafka](services/kafka.md), [RabbitMQ](services/rabbitmq.md) and [WireMock](services/wiremock.md).

## 3. Connect your application

Copy the connection details from the console as `.env`, `application.properties` or
`application.yml`. Services are published on `127.0.0.1` at their usual ports (AWS 4566, Kafka
9092, RabbitMQ 5672, WireMock 8089); change one with `port:` under the service.

## 4. Stop

`Ctrl+C` (or `docker stop stackemu`) stops the services StackEmu started. Their data stays in
Docker volumes named `stackemu-<project>-<service>` unless you set `persistence: false`.

## Settings

StackEmu itself needs no configuration. These environment variables (`-e NAME=value`) exist for
special cases:

| Variable | Default | Meaning |
|---|---|---|
| `STACKEMU_PORT` | `7070` | Console port inside the container |
| `STACKEMU_PROJECT_DIR` | `/project` | Where `stackemu.yaml` is read from |
| `STACKEMU_BIND_ADDRESS` | `127.0.0.1` | Host address the services are published on |
| `STACKEMU_ALLOWED_HOSTS` | `localhost,127.0.0.1,[::1]` | Host names the console answers to |
| `STACKEMU_KEEP_SERVICES` | `false` | Leave services running when StackEmu stops |
| `STACKEMU_SHUTDOWN_TIMEOUT` | `25s` | Total time to stop the services on shutdown; keep it below Docker's stop timeout |
| `STACKEMU_LOG_LEVEL` | `INFO` | Log level |

## Troubleshooting

| The console says | Do this |
|---|---|
| Docker is unavailable | Start StackEmu with `-v /var/run/docker.sock:/var/run/docker.sock` |
| host port N is already in use | Stop what uses it, or set `port:` under that service |
| stackemu.yaml has errors | Fix the listed fields (path and line are shown), then reload |
