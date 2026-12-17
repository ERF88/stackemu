# StackEmu

[Português (Brasil)](README.pt-BR.md)

**One container for the local services your application talks to, and one console to use them.**

Developing against AWS, Kafka, RabbitMQ or third-party HTTP APIs usually means writing a
`docker-compose.yml` for each project, finding a different UI for each service, and creating
buckets, queues, topics and mocks by hand. StackEmu replaces that with one `docker run`: it reads
your project's `stackemu.yaml`, starts each service from its official image, creates the
resources you declared, and gives you a single console with the connection details ready to copy.

> **Status:** M0 (foundation). The platform runs, reads `stackemu.yaml` and shows the overview;
> the services arrive in the next milestones.

## Quick start

```bash
cd my-project            # contains stackemu.yaml
docker run --rm --name stackemu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD":/project:ro \
  -p 127.0.0.1:7070:7070 \
  --stop-timeout 30 \
  ghcr.io/erf88/stackemu:1
```

Open <http://localhost:7070>. Without a `stackemu.yaml`, the console shows how to write one.
`Ctrl+C` stops StackEmu and the services it started.

StackEmu needs the Docker socket to start services next to itself, the same access Testcontainers
uses. Read [SECURITY.md](SECURITY.md) for what that means.

## Services

| Service | Runs | Default port | Status |
|---|---|---|---|
| AWS (S3, SQS, SNS, DynamoDB) | MiniStack | 4566 | available |
| Apache Kafka | `apache/kafka` (KRaft) | 9092 | available |
| RabbitMQ | `rabbitmq` | 5672 | available |
| WireMock | `wiremock/wiremock` | 8089 | available |

## Documentation

- [Getting started](docs/en/getting-started.md)
- [Configuration reference (`stackemu.yaml`)](docs/en/configuration.md)
- [AWS](docs/en/services/aws.md)
- [Kafka](docs/en/services/kafka.md)
- [RabbitMQ](docs/en/services/rabbitmq.md)
- [WireMock](docs/en/services/wiremock.md)
- [Architecture](docs/architecture.md) and [decisions](docs/adr/)
- [Design system](docs/design-system.md)
- [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md)

## License and trademarks

Apache License 2.0; see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

StackEmu is not affiliated with or endorsed by Amazon, the Apache Software Foundation, Broadcom
(RabbitMQ) or WireMock Inc. Their names identify the services StackEmu runs.
