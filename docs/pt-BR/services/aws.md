# AWS

[English](../../en/services/aws.md)

O StackEmu executa o [MiniStack](https://github.com/ministackorg/ministack) para S3, SQS, SNS e
DynamoDB e dá a cada um uma página no console. Região `us-east-1`, access key `test`, secret key
`test` e endereçamento S3 no estilo path.

## Configure

```yaml
version: 1
project: shop
services:
  aws:
    s3: { buckets: [uploads] }
    sqs: { queues: [{ name: orders.fifo, fifo: true }, { name: events }] }
    sns: { topics: [{ name: notifications, subscriptions: [{ queue: events }] }] }
    dynamodb:
      tables:
        - { name: customers, partitionKey: { name: id, type: S }, sortKey: { name: createdAt, type: N } }
```

Uma fila ou tópico cujo nome termina em `.fifo` é FIFO. As assinaturas apontam para filas
declaradas no mesmo arquivo. Se um recurso não puder ser criado, os outros ainda são, e o serviço
aparece como degradado com o motivo. Todos os campos estão na
[referência de configuração](../configuration.md).

## O que o console faz

- **S3:** listar, criar e apagar buckets (o bucket precisa estar vazio para ser apagado); navegar
  pelos objetos por prefixo, fazer upload e download, ver metadados e apagar; visualizar texto,
  JSON e imagens.
- **SQS:** listar, criar, configurar, purgar e apagar filas; enviar mensagens (com atributos e, em
  filas FIFO, ids de grupo e de deduplicação); ver ou receber mensagens; apagar uma mensagem
  recebida; a fila de mensagens mortas (DLQ) tem link.
- **SNS:** listar, criar e apagar tópicos; assinar e cancelar assinaturas de filas; publicar texto
  ou JSON estruturado, com atributos.
- **DynamoDB:** listar, criar e apagar tabelas; varrer itens por página; criar, editar e apagar um
  item como JSON.

### Formato dos itens do DynamoDB

Os itens são JSON comum: strings, números, booleanos, `null`, listas e mapas. Os números mantêm
todos os dígitos. Tipos que o JSON não expressa usam uma tag:

| Tipo | JSON |
|---|---|
| Binário | `{"$binary": "aGVsbG8="}` (base64) |
| Conjunto de strings | `{"$stringSet": ["a", "b"]}` |
| Conjunto de números | `{"$numberSet": [1, 2]}` |
| Conjunto de binários | `{"$binarySet": ["aGVsbG8="]}` |

Manter todos os dígitos depende de `JSON.rawJSON`, por isso as páginas do DynamoDB exigem Chrome 114+,
Firefox 135+ ou Safari 18.4+.

## Conecte sua aplicação

O console lista estes valores na visão geral (o endpoint acompanha a porta que você definir):

| Chave | Valor |
|---|---|
| `aws.endpoint` | `http://localhost:4566` |
| `aws.region` | `us-east-1` |
| `aws.access-key-id` | `test` |
| `aws.secret-access-key` | `test` |

Spring Cloud AWS (`application.properties`):

```properties
spring.cloud.aws.endpoint=http://localhost:4566
spring.cloud.aws.region.static=us-east-1
spring.cloud.aws.credentials.access-key=test
spring.cloud.aws.credentials.secret-key=test
spring.cloud.aws.s3.path-style-access-enabled=true
```

AWS CLI:

```bash
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1
aws --endpoint-url http://localhost:4566 s3 ls
aws --endpoint-url http://localhost:4566 sqs list-queues
```

## Limitações

- Ver mensagens é um receive sem visibility timeout: incrementa `ApproximateReceiveCount` e pode
  mover a mensagem para a fila de mensagens mortas.
- Não há versões de objetos S3 nem links pré-assinados.
- Os uploads pelo console são limitados a 64 MB.
