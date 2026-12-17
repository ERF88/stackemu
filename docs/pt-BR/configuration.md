# Referência de configuração: `stackemu.yaml`

[English](../en/configuration.md)

O StackEmu lê o `stackemu.yaml` da pasta do projeto montada em `/project`. Editores com suporte a
JSON Schema validam e completam o arquivo: o schema é servido em
`http://localhost:7070/schema/v1.json` e fica no repositório como `schema/stackemu-v1.json`.

```yaml
# yaml-language-server: $schema=http://localhost:7070/schema/v1.json
version: 1
project: shop
persistence: true
services: {}
```

Todo serviço também aceita `image` (para fixar outra imagem) e `port` (para publicar em outra
porta do host). Campos marcados com `*` são obrigatórios.

<!-- generated:start -->
| Campo | Tipo | Padrão | Descrição |
|---|---|---|---|
| `version` * | `1` |  | Versão do formato de configuração. Sempre 1. |
| `project` * | string |  | Nome do projeto: letras minúsculas, dígitos e hífens. Dá nome a contêineres, redes e volumes. |
| `services` | object |  | Serviços a executar. Um serviço fica ligado quando sua chave está presente. |
| `services.aws` | object |  | AWS no MiniStack: S3, SQS, SNS e DynamoDB, com os recursos a criar na partida. |
| `services.aws.s3` | object |  | Recursos S3 a criar. |
| `services.aws.s3.buckets` | array |  | Nomes de buckets: 3 a 63 letras minúsculas, dígitos, pontos e hífens. |
| `services.aws.sqs` | object |  | Recursos SQS a criar. |
| `services.aws.sqs.queues` | array |  | Filas a criar. |
| `services.aws.sns` | object |  | Recursos SNS a criar. |
| `services.aws.sns.topics` | array |  | Tópicos a criar, cada um com suas assinaturas de filas. |
| `services.aws.dynamodb` | object |  | Recursos DynamoDB a criar. |
| `services.aws.dynamodb.tables` | array |  | Tabelas a criar, com capacidade sob demanda. |
| `services.aws.image` | string |  | Imagem de contêiner a usar no lugar da padrão testada. |
| `services.aws.port` | integer |  | Porta no host para o endpoint principal do serviço. |
| `services.kafka` | object |  | Apache Kafka em modo KRaft (um nó), com os tópicos a criar na partida. |
| `services.kafka.topics` | array |  | Tópicos a criar. |
| `services.kafka.image` | string |  | Imagem de contêiner a usar no lugar da padrão testada. |
| `services.kafka.port` | integer |  | Porta no host para o endpoint principal do serviço. |
| `services.rabbitmq` | object |  | RabbitMQ (um nó, com o plugin de gerenciamento habilitado), com as exchanges e filas a declarar na partida. |
| `services.rabbitmq.exchanges` | array |  | Exchanges a declarar. |
| `services.rabbitmq.queues` | array |  | Filas a declarar, com seus bindings. |
| `services.rabbitmq.image` | string |  | Imagem de contêiner a usar no lugar da padrão testada. |
| `services.rabbitmq.port` | integer |  | Porta no host para o endpoint principal do serviço. |
| `services.wiremock` | object |  | WireMock, com uma pasta opcional de mappings a importar na partida. |
| `services.wiremock.mappings` | string |  | Pasta com os mappings e arquivos a importar, relativa ao diretório do projeto (não absoluta, sem segmentos ..). Contém mappings/ e __files/. |
| `services.wiremock.image` | string |  | Imagem de contêiner a usar no lugar da padrão testada. |
| `services.wiremock.port` | integer |  | Porta no host para o endpoint principal do serviço. |
| `persistence` | boolean | `true` | Mantém os dados dos serviços em volumes Docker entre execuções. |
<!-- generated:end -->

Esta tabela é gerada a partir do schema; não a edite à mão.
