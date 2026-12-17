# Configuration reference: `stackemu.yaml`

[Português (Brasil)](../pt-BR/configuration.md)

StackEmu reads `stackemu.yaml` from the project folder mounted at `/project`. Editors that support
JSON Schema can validate and complete it: the schema is served at
`http://localhost:7070/schema/v1.json` and kept in the repository as `schema/stackemu-v1.json`.

```yaml
# yaml-language-server: $schema=http://localhost:7070/schema/v1.json
version: 1
project: shop
persistence: true
services: {}
```

Every service also accepts `image` (to pin another image) and `port` (to publish on another host
port). Fields marked `*` are required.

<!-- generated:start -->
| Field | Type | Default | Description |
|---|---|---|---|
| `version` * | `1` |  | Configuration format version. Always 1. |
| `project` * | string |  | Project name: lower-case letters, digits, and hyphens. Names containers, networks, and volumes. |
| `services` | object |  | Services to run. A service is on when its key is present. |
| `services.aws` | object |  | AWS on MiniStack: S3, SQS, SNS, and DynamoDB, with the resources to create at start. |
| `services.aws.s3` | object |  | S3 resources to create. |
| `services.aws.s3.buckets` | array |  | Bucket names: 3 to 63 lower-case letters, digits, dots, and hyphens. |
| `services.aws.sqs` | object |  | SQS resources to create. |
| `services.aws.sqs.queues` | array |  | Queues to create. |
| `services.aws.sns` | object |  | SNS resources to create. |
| `services.aws.sns.topics` | array |  | Topics to create, each with its queue subscriptions. |
| `services.aws.dynamodb` | object |  | DynamoDB resources to create. |
| `services.aws.dynamodb.tables` | array |  | Tables to create, with on-demand capacity. |
| `services.aws.image` | string |  | Container image to use instead of the tested default. |
| `services.aws.port` | integer |  | Host port for the service's main endpoint. |
| `services.kafka` | object |  | Apache Kafka in KRaft mode (one node), with the topics to create at start. |
| `services.kafka.topics` | array |  | Topics to create. |
| `services.kafka.image` | string |  | Container image to use instead of the tested default. |
| `services.kafka.port` | integer |  | Host port for the service's main endpoint. |
| `services.rabbitmq` | object |  | RabbitMQ (one node, management plugin enabled), with the exchanges and queues to declare at start. |
| `services.rabbitmq.exchanges` | array |  | Exchanges to declare. |
| `services.rabbitmq.queues` | array |  | Queues to declare, with their bindings. |
| `services.rabbitmq.image` | string |  | Container image to use instead of the tested default. |
| `services.rabbitmq.port` | integer |  | Host port for the service's main endpoint. |
| `services.wiremock` | object |  | WireMock, with an optional folder of mappings to import at start. |
| `services.wiremock.mappings` | string |  | Folder with the mappings and files to import, relative to the project directory (not absolute, without .. segments). It holds mappings/ and __files/. |
| `services.wiremock.image` | string |  | Container image to use instead of the tested default. |
| `services.wiremock.port` | integer |  | Host port for the service's main endpoint. |
| `persistence` | boolean | `true` | Keep service data in Docker volumes between runs. |
<!-- generated:end -->

This table is generated from the schema; do not edit it by hand.
