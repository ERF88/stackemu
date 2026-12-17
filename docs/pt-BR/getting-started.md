# Primeiros passos

[English](../en/getting-started.md)

## 1. Rode o StackEmu

Você precisa de Docker (Docker Desktop, Docker Engine no Linux ou Docker no WSL2). Na pasta do
seu projeto:

```bash
docker run --rm --name stackemu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD":/project:ro \
  -p 127.0.0.1:7070:7070 \
  --stop-timeout 30 \
  ghcr.io/erf88/stackemu:1
```

Abra <http://localhost:7070>. O que cada opção faz:

| Opção | Por quê |
|---|---|
| `-v /var/run/docker.sock:…` | Permite que o StackEmu suba os serviços ao lado dele ([segurança](../../SECURITY.pt-BR.md)) |
| `-v "$PWD":/project:ro` | Permite que o StackEmu leia seu `stackemu.yaml`; somente leitura basta |
| `-p 127.0.0.1:7070:7070` | O console, acessível só pela sua máquina |
| `--stop-timeout 30` | O StackEmu para seus serviços antes de sair, então o Docker precisa esperar por ele (`stop_grace_period: 30s` no Compose) |

Se preferir Compose:

```yaml
# compose.yaml
services:
  stackemu:
    image: ghcr.io/erf88/stackemu:1
    ports: ["127.0.0.1:7070:7070"]
    stop_grace_period: 30s
    volumes:
      - /var/run/docker.sock:/var/run/docker.sock
      - .:/project:ro
```

## 2. Descreva seu projeto

Crie o `stackemu.yaml` ao lado do seu código:

```yaml
version: 1
project: shop
services:
  aws:
    s3:
      buckets: [uploads]
```

Depois clique em **Recarregar configuração** no console. O StackEmu sobe o que você declarou,
espera cada serviço ficar saudável, cria os recursos e lista os dados de conexão. Cada campo está
descrito na [referência de configuração](configuration.md).

Os serviços estão descritos em [AWS](services/aws.md), [Kafka](services/kafka.md), [RabbitMQ](services/rabbitmq.md) e [WireMock](services/wiremock.md).

## 3. Conecte sua aplicação

Copie os dados de conexão do console como `.env`, `application.properties` ou `application.yml`.
Os serviços são publicados em `127.0.0.1` nas portas de costume (AWS 4566, Kafka 9092, RabbitMQ
5672, WireMock 8089); mude uma delas com `port:` dentro do serviço.

## 4. Pare

`Ctrl+C` (ou `docker stop stackemu`) para os serviços que o StackEmu subiu. Os dados ficam em
volumes Docker chamados `stackemu-<projeto>-<serviço>`, a menos que você defina
`persistence: false`.

## Ajustes

O StackEmu em si não precisa de configuração. Estas variáveis de ambiente (`-e NOME=valor`)
existem para casos especiais:

| Variável | Padrão | Significado |
|---|---|---|
| `STACKEMU_PORT` | `7070` | Porta do console dentro do contêiner |
| `STACKEMU_PROJECT_DIR` | `/project` | De onde o `stackemu.yaml` é lido |
| `STACKEMU_BIND_ADDRESS` | `127.0.0.1` | Endereço do host onde os serviços são publicados |
| `STACKEMU_ALLOWED_HOSTS` | `localhost,127.0.0.1,[::1]` | Nomes de host a que o console responde |
| `STACKEMU_KEEP_SERVICES` | `false` | Deixa os serviços rodando quando o StackEmu para |
| `STACKEMU_SHUTDOWN_TIMEOUT` | `25s` | Tempo total para parar os serviços ao encerrar; mantenha abaixo do timeout de parada do Docker |
| `STACKEMU_LOG_LEVEL` | `INFO` | Nível de log |

## Solução de problemas

| O console diz | Faça isto |
|---|---|
| Docker indisponível | Inicie o StackEmu com `-v /var/run/docker.sock:/var/run/docker.sock` |
| host port N is already in use | Pare o que usa a porta ou defina `port:` dentro do serviço |
| O stackemu.yaml tem erros | Corrija os campos listados (caminho e linha aparecem) e recarregue |
