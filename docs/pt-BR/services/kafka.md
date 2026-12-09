# Kafka

[English](../../en/services/kafka.md)

O StackEmu executa o Apache Kafka a partir da imagem oficial `apache/kafka` em modo KRaft: um único
nó que é broker e controller ao mesmo tempo, sem ZooKeeper. Ele cria os tópicos que você declarar e
dá ao Kafka uma página no console.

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

Um tópico tem `name`, `partitions` (padrão 1) e, se quiser, `config` com qualquer configuração de
nível de tópico. O fator de replicação é sempre 1. Os tópicos que faltam são criados quando o Kafka
sobe e quando a configuração é recarregada; um tópico que já existe nunca é alterado. Se um tópico
não puder ser criado, ou se um existente tiver outro número de partições que o declarado, os outros
ainda são criados e o serviço aparece como degradado com o motivo. Todos os campos estão na
[referência de configuração](../configuration.md).

## O que o console faz

- **Tópicos:** listar, criar (partições e retenção) e apagar; ver os offsets e o líder de cada
  partição, a quantidade de mensagens, a taxa de produção e o lag dos grupos que leem o tópico;
  alterar `retention.ms`, `retention.bytes`, `cleanup.policy` e `max.message.bytes`.
- **Mensagens:** acompanhar um tópico ao vivo ou lê-lo desde o início, a partir de um offset ou de
  um horário; filtrar por chave e por conteúdo; expandir uma mensagem para ver os headers e o valor,
  com o JSON formatado. Valores que não são UTF-8 válido aparecem em base64, marcados como binários.
- **Produzir:** gravar um registro com chave, valor, headers e, se quiser, a partição.
- **Grupos de consumidores:** ver o estado, os membros e suas atribuições, e o offset confirmado e o
  lag de cada partição; resetar os offsets de um grupo num tópico para o início, o fim ou um
  horário. O Kafka só permite o reset enquanto o grupo não tem membros, então pare os consumidores
  antes.

### A leitura nunca move os seus offsets

O navegador de mensagens lê por atribuição de partições e sem grupo de consumidores (`assign`, sem
`group.id`, sem commits). Olhar um tópico nunca muda a posição dos grupos de consumidores da sua
aplicação, e o navegador nunca aparece como um grupo.

### Mensagens puladas

A visão ao vivo envia no máximo 200 mensagens por segundo ao navegador e mantém no máximo 1.000
linhas. Quando um tópico recebe mais do que isso, as mensagens mais antigas que esperavam envio são
descartadas e a página informa quantas foram puladas. Nada é removido do Kafka: para vê-las, estreite
a visão com um filtro de chave ou de conteúdo, ou comece de um offset ou horário posterior.

## Conecte sua aplicação

O Kafka tem dois listeners, porque o cliente se conecta ao endereço que o broker anuncia:

| De onde | Bootstrap servers |
|---|---|
| Sua máquina (uma aplicação na IDE, um teste, a CLI) | `localhost:9092` |
| Um contêiner na rede do projeto, `stackemu-<project>` | `kafka:19092` |

A porta no host acompanha o `port:` dentro de `kafka`, e o endereço que o broker anuncia também. O
console lista o valor na visão geral:

| Chave | Valor |
|---|---|
| `kafka.bootstrap-servers` | `localhost:9092` |

Spring for Apache Kafka (`application.properties`):

```properties
spring.kafka.bootstrap-servers=localhost:9092
```

Uma aplicação que roda num contêiner entra na rede do projeto e usa o listener interno:

```bash
docker run --network stackemu-shop -e SPRING_KAFKA_BOOTSTRAP_SERVERS=kafka:19092 my-app
```

As ferramentas de linha de comando do Kafka funcionam com qualquer um dos listeners. Na sua máquina,
com a pasta `bin/` do Kafka:

```bash
kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders.created \
  --property parse.key=true --property key.separator=:
kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders.created \
  --from-beginning --property print.key=true
```

Sem instalação local, execute-as a partir da mesma imagem, na rede do projeto:

```bash
docker run --rm -it --network stackemu-shop apache/kafka:4.2.1 \
  /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server kafka:19092 \
  --topic orders.created --group my-readers --from-beginning
```

## Limitações

- Um único broker, então o fator de replicação é sempre 1.
- Sem SASL e sem TLS: os dois listeners são texto puro e não pedem credenciais.
- As partições nunca são reduzidas, e o provisionador nunca altera um tópico que já existe. Altere a
  configuração de um tópico declarado pelo console; para mudar as partições, apague o tópico e
  recarregue a configuração para que ele seja criado de novo.
- O navegador de mensagens mostra no máximo 200 mensagens por segundo (veja
  [Mensagens puladas](#mensagens-puladas)).
