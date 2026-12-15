# RabbitMQ

[Português (Brasil)](../../pt-BR/services/rabbitmq.md)

StackEmu runs RabbitMQ from the official `rabbitmq` image, with the management plugin enabled: one
node and one virtual host. It declares the exchanges, queues and bindings you list and gives
RabbitMQ a page in the console.

## Configure

```yaml
version: 1
project: shop
services:
  rabbitmq:
    exchanges:
      - { name: orders, type: topic }
    queues:
      - name: orders.process
        bindings: [{ exchange: orders, routingKey: "order.*.created" }]
      - { name: orders.audit, type: quorum }
```

An exchange has a `name` and a `type` (`direct`, the default, `fanout`, `topic` or `headers`). A
queue has a `name`, a `type` (`classic`, the default, or `quorum`) and `bindings`, each with the
`exchange` and a `routingKey` (empty by default). Everything declared is durable. Missing resources
are declared when RabbitMQ starts and when the configuration is reloaded; one that already exists is
never changed or deleted. If a resource cannot be declared, for example because it exists with other
settings, the others are still declared and the service shows as degraded with the reason. Every
field is in the [configuration reference](../configuration.md).

## What the console does

- **Queues:** list, create (classic or quorum) and delete; see the ready and unacknowledged
  messages, the consumers, the publish and deliver rates with their recent values, and the queue's
  arguments; purge the ready messages.
- **Exchanges:** list, create and delete; see the publish-in rate and the bindings that start at the
  exchange. The default exchange (shown as "(default exchange)") and the `amq.*` ones cannot be
  deleted.
- **Bindings:** add and remove them from either side, with a routing key.
- **Publish:** send a message to an exchange, or to a queue through the default exchange, with a
  routing key, a payload, headers and properties (content type, correlation ID, message ID, reply
  to, persistent, expiration, priority, type, app ID). The dialog says whether any queue received
  it.
- **Messages:** read the first messages of a queue, up to 100, without consuming them. A payload
  that is not valid UTF-8 is shown as base64 and marked binary; one over 50,000 bytes is cut and
  marked truncated, with its real size.

The queue and exchange numbers come from RabbitMQ's own statistics, which it refreshes every 5
seconds, so the console updates at that pace.

### Reading changes order and the redelivered flag

RabbitMQ has no way to look at a message without taking it. The console takes the messages and puts
them back at once, so a read never removes anything, but:

- the messages come back marked as **redelivered**, so a second read shows the flag;
- they may return in another position, and a consumer connected at that moment can receive them in
  between.

The Messages tab says so before the first read. Do not read a queue whose order or redelivered flag
your application depends on while it is in use.

Quorum queues are read the same way and are safe to read repeatedly: on RabbitMQ 4.4.2 a message read
60 times was still in the queue, its position kept, and the broker only adds an `x-acquired-count`
header that counts the earlier reads. Reads are not failed deliveries, so the queue's delivery limit
does not drop the message.

### Why the management UI is not published

The management plugin cannot be turned off alone in the image, and its own UI would duplicate the
console. StackEmu keeps the plugin's port (15672) off the host and talks to it over the project's
network. As a result, a RabbitMQ of your own on 15672 never conflicts, and only the AMQP port is
published. The price is that StackEmu has to run in a container to reach it, which is the only
documented way to run it.

## Connect your application

| From | Address |
|---|---|
| Your machine (an application in the IDE, a test, the CLI) | `localhost:5672` |
| A container on the project's network, `stackemu-<project>` | `rabbitmq:5672` |

The host port follows `port:` under `rabbitmq`. The user and password are always `guest` and
`guest`, on the virtual host `/`. The console lists the values on the overview:

| Key | Value |
|---|---|
| `rabbitmq.host` | `localhost` |
| `rabbitmq.port` | `5672` |
| `rabbitmq.username` | `guest` |
| `rabbitmq.password` | `guest` |

Spring Boot (`application.properties`):

```properties
spring.rabbitmq.host=localhost
spring.rabbitmq.port=5672
spring.rabbitmq.username=guest
spring.rabbitmq.password=guest
```

Or as a URI, which most clients accept: `amqp://guest:guest@localhost:5672`.

An application running in a container joins the project's network and uses the internal address:

```bash
docker run --network stackemu-shop -e SPRING_RABBITMQ_HOST=rabbitmq my-app
```

## Limitations

- One virtual host, `/`, and one node.
- Only the `guest` user, with the password `guest`, and no TLS: the connection is plaintext.
- No streams, shovels or federation.
- The provisioner never changes or deletes an existing exchange or queue. To change one, delete it
  in the console and reload the configuration so that it is declared again.
- Names starting with `amq.` are reserved by RabbitMQ and cannot be created or deleted from the
  console.
- Bindings from an exchange to another exchange are listed and marked, but cannot be created here.
- StackEmu has to run in a container to reach RabbitMQ's management API (see
  [Why the management UI is not published](#why-the-management-ui-is-not-published)).
