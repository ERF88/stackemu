# Kafka

[Português (Brasil)](../../pt-BR/services/kafka.md)

StackEmu runs Apache Kafka from the official `apache/kafka` image in KRaft mode: one node that is
both broker and controller, with no ZooKeeper. It creates the topics you declare and gives Kafka a
page in the console.

## Configure

```yaml
version: 1
project: shop
services:
  kafka:
    topics:
      - { name: orders.created, partitions: 3 }
      - { name: audit, config: { retention.ms: "86400000" } }
```

A topic has a `name`, `partitions` (default 1) and, if you want, `config` with any topic-level
setting. Replication factor is always 1. Missing topics are created when Kafka starts and when the
configuration is reloaded; a topic that already exists is never altered. If one topic cannot be
created, or an existing one has another partition count than declared, the others are still
created and the service shows as degraded with the reason. Every field is in the [configuration reference](../configuration.md).

## What the console does

- **Topics:** list, create (partitions and retention), delete; see each partition's offsets and
  leader, the message count, the produce rate and the lag of the groups reading it; change
  `retention.ms`, `retention.bytes`, `cleanup.policy` and `max.message.bytes`.
- **Messages:** follow a topic live, or read it from the start, an offset or a time; filter by key
  and by content; expand a message to see its headers and its value, with JSON pretty-printed.
  Values that are not valid UTF-8 are shown as base64 and marked binary.
- **Produce:** write a record with key, value, headers and, if you want, the partition.
- **Consumer groups:** see the state, the members and their assignments, and the committed offset
  and lag of each partition; reset a group's offsets on a topic to the earliest, the latest or a
  time. Kafka only allows a reset while the group has no members, so stop its consumers first.

### Reading never moves your offsets

The message browser reads with partition assignment and no consumer group (`assign`, no
`group.id`, no commits). Looking at a topic never changes where your application's consumer groups
stand, and the browser never shows up as a group.

### Skipped messages

The live view sends at most 200 messages a second to the browser and keeps at most 1,000 rows. When
a topic receives more than that, the oldest messages waiting to be sent are dropped and the page
says how many were skipped. Nothing is removed from Kafka: narrow the view with a key or content
filter, or start from a later offset or time, to see them.

## Connect your application

Kafka has two listeners, because a client connects to whatever address the broker advertises:

| From | Bootstrap servers |
|---|---|
| Your machine (an application in the IDE, a test, the CLI) | `localhost:9092` |
| A container on the project's network, `stackemu-<project>` | `kafka:19092` |

The host port follows `port:` under `kafka`, and the address the broker advertises follows it too.
The console lists the value on the overview:

| Key | Value |
|---|---|
| `kafka.bootstrap-servers` | `localhost:9092` |

Spring for Apache Kafka (`application.properties`):

```properties
spring.kafka.bootstrap-servers=localhost:9092
```

An application running in a container joins the project's network and uses the internal listener:

```bash
docker run --network stackemu-shop -e SPRING_KAFKA_BOOTSTRAP_SERVERS=kafka:19092 my-app
```

The Kafka command-line tools work against either listener. From your machine, with Kafka's
`bin/` folder:

```bash
kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders.created \
  --property parse.key=true --property key.separator=:
kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders.created \
  --from-beginning --property print.key=true
```

Without a local install, run them from the same image on the project's network:

```bash
docker run --rm -it --network stackemu-shop apache/kafka:4.2.1 \
  /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:19092 \
  --topic orders.created --group my-readers --from-beginning
```

## Limitations

- One broker, so the replication factor is always 1.
- No SASL and no TLS: both listeners are plaintext and need no credentials.
- Partitions are never reduced, and the provisioner never alters a topic that already exists. Change
  a declared topic's config in the console; to change its partitions, delete it and reload the
  configuration so that it is created again.
- The message browser shows at most 200 messages a second (see [Skipped messages](#skipped-messages)).
