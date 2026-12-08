# AWS

[Português (Brasil)](../../pt-BR/services/aws.md)

StackEmu runs [MiniStack](https://github.com/ministackorg/ministack) for S3, SQS, SNS and
DynamoDB and gives each one a page in the console. Region `us-east-1`, access key `test`, secret
key `test`, and S3 path-style addressing.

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

A queue or topic whose name ends in `.fifo` is FIFO. Subscriptions point at queues declared in
the same file. If one resource cannot be created the others still are, and the service shows as
degraded with the reason. Every field is in the [configuration reference](../configuration.md).

## What the console does

- **S3:** list, create and delete buckets (a bucket must be empty to be deleted); browse objects by
  prefix, upload, download, see metadata, delete; preview text, JSON and images.
- **SQS:** list, create, configure, purge and delete queues; send messages (with attributes, and
  group and deduplication ids for FIFO); peek or receive messages; delete a received message; the
  dead-letter queue is linked.
- **SNS:** list, create and delete topics; subscribe and unsubscribe queues; publish plain text or
  structured JSON, with attributes.
- **DynamoDB:** list, create and delete tables; scan items a page at a time; create, edit and
  delete an item as JSON.

### DynamoDB item format

Items are plain JSON: strings, numbers, booleans, `null`, lists and maps. Numbers keep every digit.
Types JSON cannot express use a tag:

| Type | JSON |
|---|---|
| Binary | `{"$binary": "aGVsbG8="}` (base64) |
| String set | `{"$stringSet": ["a", "b"]}` |
| Number set | `{"$numberSet": [1, 2]}` |
| Binary set | `{"$binarySet": ["aGVsbG8="]}` |

Keeping every digit relies on `JSON.rawJSON`, so the DynamoDB pages need Chrome 114+, Firefox 135+ or
Safari 18.4+.

## Connect your application

The console lists these values on the overview (the endpoint follows the port you set):

| Key | Value |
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

## Limitations

- Peeking is a receive with no visibility timeout: it increments `ApproximateReceiveCount` and can
  move a message to its dead-letter queue.
- There are no S3 object versions and no presigned links.
- Uploads through the console are capped at 64 MB.
