# StackEmu

[English](README.md)

**Um contêiner para os serviços locais com que sua aplicação conversa, e um console para usá-los.**

Desenvolver contra AWS, Kafka, RabbitMQ ou APIs HTTP de terceiros costuma exigir um
`docker-compose.yml` por projeto, uma interface diferente para cada serviço e criar à mão
buckets, filas, tópicos e mocks. O StackEmu troca isso por um único `docker run`: ele lê o
`stackemu.yaml` do projeto, sobe cada serviço a partir da imagem oficial, cria os recursos
declarados e oferece um console único com os dados de conexão prontos para copiar.

> **Situação:** M0 (fundação). A plataforma roda, lê o `stackemu.yaml` e mostra a visão geral;
> os serviços chegam nos próximos marcos.

## Início rápido

```bash
cd meu-projeto           # contém stackemu.yaml
docker run --rm --name stackemu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD":/project:ro \
  -p 127.0.0.1:7070:7070 \
  --stop-timeout 30 \
  ghcr.io/erf88/stackemu:1
```

Abra <http://localhost:7070>. Sem `stackemu.yaml`, o console mostra como escrever um.
`Ctrl+C` para o StackEmu e os serviços que ele subiu.

O StackEmu precisa do socket do Docker para subir serviços ao lado dele, o mesmo acesso que o
Testcontainers usa. Leia o [SECURITY.pt-BR.md](SECURITY.pt-BR.md) para entender o que isso significa.

## Serviços

| Serviço | Roda | Porta padrão | Situação |
|---|---|---|---|
| AWS (S3, SQS, SNS, DynamoDB) | MiniStack | 4566 | disponível |
| Apache Kafka | `apache/kafka` (KRaft) | 9092 | disponível |
| RabbitMQ | `rabbitmq` | 5672 | disponível |
| WireMock | `wiremock/wiremock` | 8089 | disponível |

## Documentação

- [Primeiros passos](docs/pt-BR/getting-started.md)
- [Referência de configuração (`stackemu.yaml`)](docs/pt-BR/configuration.md)
- [AWS](docs/pt-BR/services/aws.md)
- [Kafka](docs/pt-BR/services/kafka.md)
- [RabbitMQ](docs/pt-BR/services/rabbitmq.md)
- [WireMock](docs/pt-BR/services/wiremock.md)
- [Arquitetura](docs/architecture.md) e [decisões](docs/adr/) (em inglês)
- [Design system](docs/design-system.md) (em inglês)
- [Como contribuir](CONTRIBUTING.pt-BR.md) · [Segurança](SECURITY.pt-BR.md) · [Código de conduta](CODE_OF_CONDUCT.md)

## Licença e marcas

Apache License 2.0; veja [LICENSE](LICENSE) e [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

O StackEmu não é afiliado nem endossado por Amazon, Apache Software Foundation, Broadcom
(RabbitMQ) ou WireMock Inc. Os nomes apenas identificam os serviços que o StackEmu executa.
