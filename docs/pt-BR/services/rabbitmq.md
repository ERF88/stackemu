# RabbitMQ

[English](../../en/services/rabbitmq.md)

O StackEmu executa o RabbitMQ a partir da imagem oficial `rabbitmq`, com o plugin de gerenciamento
habilitado: um único nó e um único virtual host. Ele declara as exchanges, filas e bindings que você
listar e dá ao RabbitMQ uma página no console.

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

Uma exchange tem `name` e `type` (`direct`, o padrão, `fanout`, `topic` ou `headers`). Uma fila tem
`name`, `type` (`classic`, o padrão, ou `quorum`) e `bindings`, cada um com a `exchange` e uma
`routingKey` (vazia por padrão). Tudo o que é declarado é durável. Os recursos que faltam são
declarados quando o RabbitMQ sobe e quando a configuração é recarregada; um que já existe nunca é
alterado nem apagado. Se um recurso não puder ser declarado, por exemplo porque existe com outras
configurações, os outros ainda são declarados e o serviço aparece como degradado com o motivo.
Todos os campos estão na [referência de configuração](../configuration.md).

## O que o console faz

- **Filas:** listar, criar (clássica ou quorum) e apagar; ver as mensagens prontas e não
  confirmadas, os consumidores, as taxas de publicação e de entrega com os valores recentes e os
  argumentos da fila; esvaziar as mensagens prontas (purge).
- **Exchanges:** listar, criar e apagar; ver a taxa de publicação e os bindings que partem da
  exchange. A exchange padrão (mostrada como "(default exchange)") e as `amq.*` não podem ser
  apagadas.
- **Bindings:** adicionar e remover dos dois lados, com uma routing key.
- **Publicar:** enviar uma mensagem a uma exchange, ou a uma fila pela exchange padrão, com routing
  key, payload, headers e propriedades (content type, correlation ID, message ID, reply to,
  persistent, expiration, priority, type, app ID). O diálogo diz se alguma fila recebeu a mensagem.
- **Mensagens:** ler as primeiras mensagens de uma fila, até 100, sem consumi-las. Um payload que
  não é UTF-8 válido aparece em base64, marcado como binário; um com mais de 50.000 bytes é cortado
  e marcado como truncado, com o tamanho real.

Os números de filas e exchanges vêm das estatísticas do próprio RabbitMQ, que ele atualiza a cada 5
segundos, então o console acompanha esse ritmo.

### Ler muda a ordem e a marca de reentrega

O RabbitMQ não tem como olhar uma mensagem sem pegá-la. O console pega as mensagens e as devolve na
hora, então uma leitura nunca remove nada, mas:

- as mensagens voltam marcadas como **redelivered** (reentregues), e uma segunda leitura mostra a
  marca;
- elas podem voltar em outra posição, e um consumidor conectado naquele instante pode recebê-las
  nesse intervalo.

A aba Mensagens avisa isso antes da primeira leitura. Não leia uma fila cuja ordem ou marca de
reentrega a sua aplicação use enquanto ela estiver em uso.

As filas quorum são lidas do mesmo jeito e podem ser lidas repetidamente: no RabbitMQ 4.4.2 uma
mensagem lida 60 vezes continuou na fila, na mesma posição, e o broker apenas acrescenta o header
`x-acquired-count`, que conta as leituras anteriores. Leituras não são entregas falhas, então o
limite de entregas da fila não descarta a mensagem.

### Por que a UI de gerenciamento não é publicada

O plugin de gerenciamento não pode ser desligado sozinho na imagem, e a UI dele duplicaria o
console. O StackEmu mantém a porta do plugin (15672) fora do host e fala com ela pela rede do
projeto. Com isso, um RabbitMQ seu na 15672 nunca conflita, e só a porta AMQP é publicada. O custo é
que o StackEmu precisa rodar em um contêiner para alcançá-la, que é a única forma documentada de
executá-lo.

## Conecte sua aplicação

| De onde | Endereço |
|---|---|
| Sua máquina (uma aplicação na IDE, um teste, a CLI) | `localhost:5672` |
| Um contêiner na rede do projeto, `stackemu-<projeto>` | `rabbitmq:5672` |

A porta no host segue o `port:` de `rabbitmq`. O usuário e a senha são sempre `guest` e `guest`, no
virtual host `/`. O console lista os valores na visão geral:

| Chave | Valor |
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

Ou como URI, que a maioria dos clientes aceita: `amqp://guest:guest@localhost:5672`.

Uma aplicação rodando em contêiner entra na rede do projeto e usa o endereço interno:

```bash
docker run --network stackemu-shop -e SPRING_RABBITMQ_HOST=rabbitmq my-app
```

## Limitações

- Um virtual host, `/`, e um nó.
- Só o usuário `guest`, com a senha `guest`, e sem TLS: a conexão é em texto puro.
- Sem streams, shovels nem federation.
- O provisionador nunca altera nem apaga uma exchange ou fila que já existe. Para mudar uma, apague-a
  no console e recarregue a configuração para que seja declarada de novo.
- Nomes que começam com `amq.` são reservados pelo RabbitMQ e não podem ser criados nem apagados
  pelo console.
- Bindings de uma exchange para outra exchange são listados e marcados, mas não podem ser criados
  aqui.
- O StackEmu precisa rodar em um contêiner para alcançar a API de gerenciamento do RabbitMQ (veja
  [Por que a UI de gerenciamento não é publicada](#por-que-a-ui-de-gerenciamento-não-é-publicada)).
