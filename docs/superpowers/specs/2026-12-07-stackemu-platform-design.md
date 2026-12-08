# StackEmu Platform — documento de design

- **Data:** 2026-12-07
- **Estado:** rascunho para aprovação
- **Substitui:** o protótipo atual (`ERF88/StackEmu`, console Quarkus + Qute + htmx e CLI nativo), que fica como referência e não recebe novas funcionalidades.

## 1. Intenção

### O problema

Para desenvolver uma aplicação que conversa com AWS, Kafka, RabbitMQ ou APIs HTTP de terceiros, o desenvolvedor hoje:

1. escreve e mantém um `docker-compose.yml` por projeto, juntando MiniStack ou LocalStack, um broker Kafka, um RabbitMQ, um WireMock;
2. procura uma interface gráfica diferente para cada serviço (Kafka UI, painel do RabbitMQ, AWS CLI, arquivos JSON do WireMock);
3. cria à mão, ou com scripts, os recursos de que a aplicação precisa: buckets, filas, tópicos, exchanges, mocks;
4. repete tudo isso em cada projeto e em cada máquina do time.

### A proposta

O StackEmu é uma **plataforma guarda-chuva de serviços locais para desenvolvimento**. O desenvolvedor roda **uma imagem**, aponta para o `stackemu.yaml` do projeto, e recebe:

- os serviços que o projeto declara, cada um na sua imagem oficial, já saudáveis;
- os recursos declarados já criados;
- **um console único**, com a mesma linguagem visual para todos os serviços;
- os dados de conexão prontos para copiar para a aplicação.

### Para quem

Qualquer desenvolvedor backend que hoje monta esse ambiente sozinho. O projeto é aberto ao uso e à contribuição; um time pode padronizar o ambiente colocando o `stackemu.yaml` no repositório da aplicação.

### Como medimos sucesso

- **Do zero ao console em um comando:** com as imagens já baixadas, `docker run` até "todos os serviços prontos" em menos de 30 s para AWS + Kafka + RabbitMQ + WireMock numa máquina de desenvolvimento comum.
- **Nenhum compose escrito pelo usuário** para os serviços suportados.
- **Um serviço novo cabe em um módulo:** adicionar um serviço é um PR contido num módulo de backend e numa pasta de frontend, sem tocar no núcleo.
- **Contribuição sem atrito:** um contribuidor clona, roda um comando e tem o ambiente de desenvolvimento e os testes funcionando.

## 2. Objetivos, não-objetivos e anti-objetivos

### Objetivos (1.0)

- Orquestrar, a partir de um único contêiner, os serviços declarados no `stackemu.yaml`.
- Serviços da 1.0: **AWS** (via MiniStack: S3, SQS, SNS, DynamoDB), **Kafka**, **RabbitMQ**, **WireMock**.
- Criar no início os recursos declarados, de forma idempotente.
- Console web para inspecionar e exercitar cada serviço, com dados ao vivo onde fizer sentido.
- Arquitetura de módulos para que novos serviços (Redis, PostgreSQL, Mailpit, Keycloak…) entrem sem mudar o núcleo.
- Documentação, testes e processo de projeto aberto profissional.

### Não-objetivos

- Emular a nuvem: o StackEmu orquestra emuladores e serviços reais; a fidelidade à AWS é a do MiniStack.
- Clonar o console da AWS ou administrar cada serviço por completo. O console cobre o que o desenvolvedor faz no dia a dia.
- Hospedar um ambiente compartilhado ou remoto, multiusuário, com autenticação de usuários. (Conectar o console a um serviço de outro ambiente é outra coisa e está na seção 6.7.)
- Produção, Kubernetes, alta disponibilidade.
- Substituir o Testcontainers nos testes automatizados da aplicação do usuário (podemos documentar como usar os dois juntos).

### Anti-objetivos (falha mesmo que funcione)

- Uma imagem pesada que traz serviços que o projeto não usa.
- Mostrar no console uma operação que o serviço por trás não suporta.
- Expor o console ou os serviços fora da máquina por padrão.
- Telemetria, conta ou login obrigatórios.
- Um núcleo que precisa conhecer cada serviço pelo nome.

## 3. Restrições

- Funciona onde o desenvolvedor já tem Docker: Docker Desktop (macOS, Windows), Docker Engine no Linux, Docker no WSL2. Podman com socket compatível é "melhor esforço".
- Funciona sem rede depois que as imagens foram baixadas.
- Todas as portas publicadas só em `127.0.0.1` por padrão.
- Nada de fontes, ícones ou scripts vindos da internet em tempo de execução.
- Sem segredos no `stackemu.yaml`; credenciais de desenvolvimento são fixas e públicas (como `guest/guest`).

## 4. Abordagens consideradas

### 4.1 Como o StackEmu roda

| Abordagem | Como é | A favor | Contra |
|---|---|---|---|
| **A. Imagem com tudo dentro** | MiniStack, Kafka, RabbitMQ e WireMock no mesmo contêiner, ligados por um supervisor | Um contêiner, explicação simples | Mais de 2 GB; trava a versão de cada serviço; todo update gera imagem nova; processos disputando um só contêiner |
| **B. Plano de controle que sobe os serviços** ✅ | Uma imagem leve com console e orquestrador; recebe o socket do Docker e sobe, ao lado, só os serviços declarados, cada um na imagem oficial | Download pequeno; versões independentes; mesmo modelo do Testcontainers | Precisa do socket do Docker (equivale a root na máquina) |
| **C. CLI que gera um compose** | Um binário lê o yaml e roda `docker compose` | Transparente | Volta a exigir instalar algo além do Docker; o console vira um serviço a mais |

**Escolhida: B.** Atende "só rodar a imagem" e "não baixar o que não uso". O risco do socket é o mesmo que o desenvolvedor já aceita com Testcontainers e é documentado em `SECURITY.md`.

### 4.2 Backend

| Abordagem | A favor | Contra |
|---|---|---|
| **Java 25 + Quarkus** ✅ | Clientes oficiais mais completos para AWS, Kafka e RabbitMQ; experiência do mantenedor; Quarkus com bom tempo de subida e testes rápidos | Imagem JVM maior que um binário Go |
| Go | Padrão em ferramentas que controlam Docker; binário pequeno | Cliente Kafka inferior; mantenedor e público-alvo mais fortes em Java |
| Node/TypeScript ponta a ponta | Uma linguagem só | Clientes Kafka e AMQP menos maduros; orquestração e concorrência mais frágeis |

**Escolhida: Java 25 + Quarkus.**

### 4.3 Frontend

| Abordagem | A favor | Contra |
|---|---|---|
| Server-rendered (Qute + htmx), como hoje | Pouco JavaScript | Telas ao vivo (Kafka, RabbitMQ, WireMock) ficam caras; não gera uma API reutilizável; o protótipo chegou a 7,8 mil linhas de CSS/TS próprios |
| **SPA React + TypeScript sobre API REST/OpenAPI + SSE** ✅ | Ecossistema e componentes acessíveis prontos; API reutilizável por CLI e automação; dados ao vivo naturais | Duas linguagens e um build de frontend |

**Escolhida: SPA React**, servida pelo próprio Quarkus.

### 4.4 Direção visual

Foram comparadas três direções (Graphite escuro e denso, Workbench claro e neutro, Signal com gradientes e cor por serviço). **Escolhida: Workbench, com a cor por serviço da Signal usada só para orientação.** Telas-chave aprovadas: visão geral, fila RabbitMQ e WireMock (seção 9).

## 5. Experiência do usuário

### 5.1 Primeiro uso

```bash
cd meu-projeto            # contém stackemu.yaml
docker run --rm --name stackemu \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v "$PWD":/project:ro \
  -p 127.0.0.1:7070:7070 \
  ghcr.io/erf88/stackemu:1
```

- O console abre em `http://localhost:7070`.
- Sem `stackemu.yaml`, o StackEmu sobe sem serviços e o console mostra como criar o arquivo, com um exemplo.
- `Ctrl+C` ou `docker stop stackemu` para os serviços filhos; os dados persistem em volumes por projeto, a menos que `persistence: false`.
- A documentação também traz o mesmo comando como trecho de `compose.yaml`, para quem prefere.

### 5.2 `stackemu.yaml` (esquema v1)

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/ERF88/stackemu/main/schema/stackemu-v1.json
version: 1
project: checkout-service

services:
  aws:
    s3:
      buckets: [uploads, invoices]
    sqs:
      queues:
        - name: orders
        - name: orders.fifo
          fifo: true
    sns:
      topics:
        - name: order-created
          subscriptions: [{ queue: orders }]
    dynamodb:
      tables:
        - name: orders
          partitionKey: { name: orderId, type: string }
          sortKey: { name: createdAt, type: number }

  kafka:
    topics:
      - name: orders.created
        partitions: 3

  rabbitmq:
    exchanges:
      - { name: orders, type: topic }
    queues:
      - name: orders.process
        bindings: [{ exchange: orders, routingKey: "order.*.created" }]

  wiremock:
    mappings: ./wiremock     # pasta com mappings/ e __files/, montada no contêiner

persistence: true
```

Regras:

- Um serviço está ligado se a sua chave existe em `services`. `kafka: {}` liga o Kafka sem recursos.
- Cada módulo publica o seu trecho do JSON Schema; o núcleo monta o esquema completo. O build grava esse esquema em `schema/stackemu-v1.json` no repositório (autocompletar no editor via `$schema`) e o console também o serve em `/schema/v1.json`. Um teste falha se o arquivo versionado divergir do gerado.
- Validação com mensagens precisas e caminho do erro (`services.kafka.topics[0].partitions: deve ser ≥ 1`).
- Overrides opcionais por serviço: `image` (para fixar outra versão), `port`.

### 5.3 Portas padrão

| Serviço | Porta no host |
|---|---|
| Console | 7070 |
| AWS (MiniStack) | 4566 |
| Kafka | 9092 |
| RabbitMQ AMQP | 5672 |
| WireMock | 8089 |

Conflito de porta é detectado antes de subir e mostrado no console com a sugestão de override.

## 6. Arquitetura

### 6.1 Visão de contexto

```mermaid
flowchart LR
  dev[Desenvolvedor] -->|navegador :7070| se
  app[Aplicação do dev] -->|SDKs: 4566, 9092, 5672, 8089| svc
  subgraph host[Docker no host]
    se[stackemu<br/>console + orquestrador]
    subgraph svc[Serviços do projeto]
      ms[MiniStack]
      kf[Kafka]
      rb[RabbitMQ]
      wm[WireMock]
    end
  end
  se -->|Docker Engine API via socket| host
  se -->|clientes AWS, Kafka, AMQP, HTTP| svc
```

### 6.2 Orquestração

- O orquestrador usa a Docker Engine API pelo socket montado (biblioteca `docker-java`, transporte Apache HttpClient 5).
- **Reconciliação:** lê o `stackemu.yaml`, calcula o estado desejado (serviços, rede, volumes) e compara com o real, filtrando por rótulos. Cria o que falta, recria o que mudou, remove o que saiu. Rodar de novo com o mesmo yaml não muda nada.
- **Rótulos** em tudo que cria: `dev.stackemu.project=<project>`, `dev.stackemu.service=<id>`, `dev.stackemu.version=<v>`. Nunca toca em contêineres sem esses rótulos.
- **Rede:** uma rede bridge `stackemu-<project>`; o próprio StackEmu se conecta a ela para falar com os serviços pelo nome. Para isso ele descobre o próprio contêiner inspecionando o seu hostname (que o Docker define como o id do contêiner).
- **Dois caminhos de acesso:** a aplicação do dev, rodando no host, usa as portas publicadas em `127.0.0.1`; o StackEmu e qualquer contêiner ligado à rede `stackemu-<project>` usam o nome do serviço. O Kafka precisa de dois listeners anunciados (`INTERNAL://kafka:19092` e `EXTERNAL://localhost:9092`); outros serviços que anunciam endereço seguem a mesma regra. A documentação mostra como uma aplicação em contêiner entra na rede.
- **Arquivos do projeto:** o StackEmu nunca monta pastas do projeto nos serviços, porque o caminho `/project` só existe dentro dele (o Docker resolveria o caminho no host). Ele lê os arquivos e os entrega pela API de cada serviço (ex.: mappings e `__files` do WireMock pela API admin).
- **Adoção:** se o StackEmu morrer sem desligar os filhos, o próximo início encontra os contêineres pelos rótulos e os adota em vez de duplicá-los.
- **Volumes:** `stackemu-<project>-<service>` quando `persistence: true`.
- **Saúde:** cada módulo define a verificação (HTTP, porta TCP, comando). O console mostra estados `starting`, `ready`, `degraded`, `stopped`, `failed`, com a causa.
- **Desligamento:** no SIGTERM, para os filhos em ordem reversa, com prazo. Uma opção `keepServices` deixa os filhos rodando entre reinícios do console, para desenvolvimento do próprio StackEmu.
- **Imagens:** versões fixadas por digest em cada release; baixa só se faltar; mostra progresso no console. Sem rede e sem a imagem, o serviço fica `failed` com a causa explícita.
- **Recursos declarados:** depois que o serviço fica `ready`, o módulo cria os recursos de forma idempotente. Uma falha num recurso não derruba o serviço; aparece no console e no feed de atividade.

### 6.3 Módulos de serviço

O núcleo não conhece serviços pelo nome. Cada serviço é um módulo Maven que implementa um contrato:

```java
public interface ServiceModule {
    ServiceDescriptor descriptor();      // id, nome, cor, imagem, portas, env, volumes, saúde
    JsonSchema configSchema();           // trecho do stackemu.yaml
    Provisioner provisioner();           // cria os recursos declarados, idempotente
    List<ConnectionInfo> connections();  // o que a aplicação do dev precisa (endpoint, bootstrap, URL AMQP)
}
```

- A API REST do serviço fica no próprio módulo (recursos JAX-RS sob `/api/v1/services/<id>/…`).
- O frontend de cada serviço fica numa pasta própria (`ui/src/services/<id>/`) e se registra num manifesto: ícone, cor, rotas, entradas da lista de recursos.
- Um teste de arquitetura garante que nenhum módulo de serviço depende de outro, e que o núcleo não depende de nenhum.

### 6.4 Organização do código

```
stackemu/
├── core/              domínio, contratos (ServiceModule, Orchestrator), configuração, eventos
├── runtime-docker/    adaptador da Docker Engine API
├── services/
│   ├── aws/           MiniStack: S3, SQS, SNS, DynamoDB
│   ├── kafka/
│   ├── rabbitmq/
│   └── wiremock/
├── app/               montagem Quarkus: API, SSE, segurança local, serve a UI
├── ui/                SPA React
├── e2e/               Playwright contra a stack completa
└── docs/
```

Dentro de cada módulo, camadas hexagonais: `domain` (sem dependências de framework), `application` (casos de uso e portas), `adapter` (clientes, REST). Regras verificadas por ArchUnit.

### 6.5 API

- REST JSON sob `/api/v1`, descrita em OpenAPI gerado pelo SmallRye OpenAPI.
- Erros no formato RFC 9457 (`application/problem+json`), com um `type` estável por falha (`not-found`, `conflict`, `invalid`, `service-unavailable`, `unsupported`).
- Dados ao vivo por **Server-Sent Events**: mensagens Kafka, estatísticas de filas, journal do WireMock, estado dos serviços, feed de atividade. SSE em vez de WebSocket porque o fluxo é só servidor → navegador e funciona com HTTP comum.
- **Volume ao vivo sob controle:** cada fluxo tem um limite de eventos por segundo; acima dele, o servidor envia lotes e um contador de "N mensagens omitidas". A UI guarda no máximo as últimas 1.000 linhas por tela.
- **Ler sem efeito colateral:** o navegador de mensagens do Kafka usa `assign` sem grupo de consumidores, para não criar grupos nem mexer em offsets da aplicação.
- Cliente TypeScript gerado a partir do OpenAPI (`openapi-typescript` + `openapi-fetch`); o build falha se a UI usar uma rota ou campo que não existe.
- Um teste compara o OpenAPI com o da última versão publicada e aponta mudanças incompatíveis.

### 6.6 Segurança local

- O console escuta em `0.0.0.0` dentro do contêiner, mas o comando documentado publica só em `127.0.0.1`.
- **Proteção contra DNS rebinding:** a API recusa requisições cujo `Host` não seja `localhost`, `127.0.0.1` ou `[::1]` (configurável).
- **CSRF:** toda mutação (POST, PUT, PATCH, DELETE) com `Origin` exige um `Origin` igual ao do console; um `Origin` de outro site ou `null` é recusado. POST e PATCH também exigem JSON (`Content-Type: application/json`); PUT e DELETE não, para que o upload de objetos envie bytes crus. O motivo: o servidor não responde CORS, um formulário HTML só envia GET e POST, e PUT e DELETE vindos de outra origem pedem um preflight que nunca é concedido.
- `SECURITY.md` explica o que significa montar o socket do Docker e como reportar vulnerabilidades.

### 6.7 Serviços externos (conectar em vez de subir)

Além de subir um serviço (modo `managed`, o padrão), o StackEmu pode **conectar o console a um serviço que já existe** em outro lugar (modo `external`): um Kafka do ambiente de desenvolvimento do time, um LocalStack já rodando num compose, um RabbitMQ de homologação, uma conta AWS de sandbox.

```yaml
services:
  kafka:
    external:
      name: kafka-dev            # rótulo exibido no console
      bootstrap: kafka.dev.empresa.local:9092
      auth: { type: sasl-scram, username: ${KAFKA_USER}, password: ${KAFKA_PASSWORD} }
    topics: [orders.created]     # em external, recursos declarados só são verificados, nunca criados
```

Regras:

- **O contrato de módulo nasce preparado no M0:** o módulo recebe uma `ServiceConnection` (endereço, credenciais, TLS) e não sabe se o serviço foi subido pelo StackEmu ou não. No modo `managed`, o orquestrador monta essa conexão; no `external`, ela vem do yaml.
- **Credenciais nunca no yaml:** só referências `${VAR}` resolvidas de variáveis de ambiente passadas ao contêiner (`-e` ou `--env-file`). A API e o console nunca devolvem os valores.
- **Somente leitura por padrão:** em `external`, o console lista e lê, mas criar, publicar, purgar e apagar ficam desabilitados até o yaml dizer `allowWrites: true`. Ações destrutivas continuam pedindo confirmação com o nome do ambiente.
- **Sempre visível:** um serviço externo mostra no trilho e no cabeçalho um selo com o nome do ambiente (ex.: `kafka-dev`) numa faixa de cor de atenção, para ninguém confundir com o local.
- **AWS real:** o modo `external` da AWS aceita um perfil ou credenciais de uma conta real. Além do somente leitura padrão, a escrita numa conta real exige confirmar o id da conta na primeira ação de cada sessão. A documentação desaconselha usar contas de produção.
- **Recursos declarados** em `external` são só verificados e aparecem como "presente" ou "ausente"; o StackEmu nunca os cria num ambiente que não é dele.
- **Fora de escopo:** túneis SSH, VPN, proxies corporativos. Se a máquina alcança o endereço, o StackEmu alcança.

**Quando entra:** o contrato no M0; a funcionalidade na versão 1.1, logo depois da 1.0. Primeiro os quatro serviços precisam estar sólidos no modo `managed`.

### 6.8 Configuração do próprio StackEmu

Variáveis de ambiente com prefixo `STACKEMU_` (porta do console, caminho do projeto, hosts permitidos, `keepServices`, nível de log). Nenhuma é obrigatória.

## 7. Serviços da 1.0

O escopo de cada tela segue o que o desenvolvedor faz no dia a dia. Operações que o serviço por trás não suporta não aparecem.

### AWS (MiniStack)

- **S3:** buckets (listar, criar, apagar); objetos (navegar por prefixo, upload, download, ver metadados, apagar); visualização de texto, JSON e imagem.
- **SQS:** filas (listar, criar, configurar, purgar, apagar); enviar (com atributos, FIFO); receber e ver sem apagar; apagar mensagens; DLQ visível.
- **SNS:** tópicos; assinaturas para SQS; publicar (texto, JSON estruturado).
- **DynamoDB:** tabelas; itens por varredura paginada; criar, editar e apagar item como JSON (com as tags de tipo do protótipo: `$binary`, `$stringSet`, `$numberSet`, `$binarySet`).

### Kafka (imagem oficial `apache/kafka`, modo KRaft)

- Tópicos: listar, criar (partições, retenção), apagar, configuração.
- Mensagens: ao vivo e a partir de um offset ou horário; filtro por chave e conteúdo; ver headers; JSON formatado.
- Produzir: chave, valor, headers, partição opcional.
- Grupos de consumidores: membros, offsets, lag por partição; resetar offsets com confirmação.

### RabbitMQ (imagem oficial `rabbitmq`)

- Filas: listar, criar, apagar, purgar; prontas, sem ack, consumidores, taxas.
- Exchanges e bindings: listar, criar, apagar.
- Publicar numa exchange com routing key, headers e propriedades.
- Ler mensagens sem consumir (requeue), com aviso de que isso altera a ordem.
- Estatísticas via a API HTTP do plugin de management, habilitado no contêiner mas sem expor a UI dele.

### WireMock (imagem oficial `wiremock/wiremock`)

- Requisições ao vivo (journal), com destaque para as sem match.
- Criar mock a partir de uma requisição sem match, com o editor já preenchido.
- Mocks: listar, criar, editar e apagar; importar a pasta declarada no yaml; exportar.
- Gravação (record/playback) para capturar um serviço real: fica para depois da 1.0.

## 8. Design system

Documentado em `docs/design-system.md` e demonstrado no Storybook.

### 8.1 Princípios

1. **Os dados primeiro:** superfícies neutras; a cor só aparece quando carrega significado.
2. **Um esqueleto para todos os serviços:** quem aprendeu uma tela sabe usar as outras.
3. **O estado sempre visível:** saudável, atenção ou erro aparecem com cor, ícone e texto, nunca só com cor.
4. **Ações proporcionais:** o comum é direto; o destrutivo é explícito e diz o que vai acontecer.
5. **Local e rápido:** nada vindo da internet; nada de animação decorativa.

### 8.2 Cores

Definidas em OKLCH como variáveis CSS, com versões clara e escura do mesmo papel.

| Papel | Uso | Claro (ref.) | Escuro (ref.) |
|---|---|---|---|
| Neutros (12 passos) | fundos, superfícies, bordas, texto | escala cinza levemente fria (`#fbfbfc` → `#1c2024`) | `#111113` → `#edeef0` |
| **Acento (índigo)** | ação primária, foco, seleção, links | `#4f46e5` | `#6366f1` |
| Sucesso | saudável, pronto | `#166534` em `#dcfce7` | `#86efac` |
| Atenção | degradado, lag alto | `#92400e` em `#fef3c7` | `#fbbf24` |
| Erro | falha, sem match | `#991b1b` em `#fee2e2` | `#fca5a5` |
| **Cor do serviço** | só orientação: ícone do trilho, marcador de seção, gráficos daquele serviço | AWS `#ea580c`, Kafka `#7c3aed`, RabbitMQ `#d97706`, WireMock `#059669` | versões mais claras das mesmas |

Regra: **índigo = ação; cor do serviço = onde estou; verde/âmbar/vermelho = estado; o resto é neutro.** Todo texto atinge contraste WCAG 2.2 AA nos dois temas (verificado por teste automatizado).

### 8.3 Tipografia, espaço e forma

- **Inter** (interface) e **JetBrains Mono** (identificadores, payloads, endpoints), ambas variáveis e servidas localmente.
- Escala tipográfica de 6 tamanhos (11, 12, 13, 15, 18, 24 px). Números tabulares em métricas.
- Espaçamento em múltiplos de 4 px. Raios de 6 px (controles) e 8–10 px (cartões).
- Duas densidades: confortável (padrão) e compacta.

### 8.4 Ícones

- `lucide-react` para ícones de interface.
- **Ícones públicos dos serviços**, para o dev reconhecer cada um à primeira vista: os logotipos de Kafka, RabbitMQ, WireMock e AWS vêm de pacotes abertos, como o Simple Icons (CC0). Os ícones dos serviços da AWS (S3, SQS, SNS, DynamoDB) vêm do pacote oficial AWS Architecture Icons. Nos mockups as letras eram só marcadores.
- Os ícones ficam versionados no repositório, sem buscar nada da internet, num **registro único** (`ui/src/brand/`) com a origem e a licença de cada um em `THIRD_PARTY_NOTICES.md`. Assim qualquer ícone pode ser trocado num só lugar se um dono de marca pedir.
- Uso nominativo: o ícone só identifica o serviço. O README e a tela "Sobre" dizem que o StackEmu não é afiliado nem endossado por Amazon, Apache Software Foundation, Broadcom (RabbitMQ) ou WireMock Inc.
- Tarefa do M0: conferir a licença e a política de marca de cada ícone escolhido antes de incluí-lo. Se um pacote não estiver disponível ou não permitir o uso numa interface, aquele serviço usa uma marca própria na mesma grade.

### 8.5 Esqueleto de layout

```
┌──────┬───────────────┬──────────────────────────────────────────────┐
│ ⌂    │ Filtrar…      │ Kafka / tópicos                               │
│ ──   │ TÓPICOS       │ orders.created   ● ao vivo   [Pausar][Produzir]│
│ AWS  │ ▸ orders…  3p │ ───────────────────────────────────────────── │
│ KF ◀ │   payments 6p │ Visão geral | Mensagens | Grupos | Config     │
│ MQ   │   audit    1p │ [métrica] [métrica] [métrica]                 │
│ WM   │               │ lista/tabela/editor fluido                    │
│      │               │                                               │
│ ⚙    │               │                                               │
└──────┴───────────────┴──────────────────────────────────────────────┘
 trilho   lista de        recurso: cabeçalho, abas, métricas, conteúdo
          recursos
```

- **Trilho:** visão geral, um ícone por serviço ligado (com estado), configurações. Um traço na cor do serviço marca o atual.
- **Lista de recursos:** filtro, grupos (ex.: filas e exchanges), contagens. Recolhível.
- **Área do recurso:** breadcrumb, nome, estado, ações; abas; métricas; conteúdo fluido.
- **Responsivo:** abaixo de 1024 px a lista vira gaveta; abaixo de 640 px o trilho vira barra inferior. O console é feito para desktop, mas não quebra no celular.
- **Paleta de comandos** (`Ctrl/⌘+K`): ir para qualquer recurso ou ação.

### 8.6 Componentes

Base **shadcn/ui** (Radix + Tailwind v4), copiados para o repositório e ajustados aos tokens. Componentes próprios:

- `ServiceRail`, `ResourceList`, `ResourceHeader`, `StatusBadge`, `MetricCard` (com sparkline), `ConnectionBlock` (copiar como `.env`, `application.properties`, `application.yml`);
- `LiveTable` (virtualizada, com pausa e "novas mensagens" sem pular a rolagem);
- `PayloadViewer` e `PayloadEditor` (CodeMirror 6: JSON, XML, texto; formatar e validar);
- `ConfirmDialog` (destrutivo, com digitação do nome quando irreversível);
- `EmptyState`, `ErrorState` (com a causa e a próxima ação), `ActivityFeed`.

Cada componente tem uma história no Storybook com estados (vazio, carregando, erro, muitos dados) e passa no addon de acessibilidade.

### 8.7 Acessibilidade e idioma

- WCAG 2.2 AA: navegação por teclado completa, foco visível, regiões ao vivo para novidades, `prefers-reduced-motion`.
- Interface em inglês e português do Brasil (`i18next`); inglês é o padrão e a fonte das chaves.
- Temas: sistema, claro, escuro.

## 9. Telas aprovadas

Os mockups estão em `.superpowers/brainstorm/` (fora do git) e serão recriados como histórias do Storybook.

1. **Visão geral:** cartões por serviço (estado, versão, contagens); bloco de conexão com cópia em três formatos; feed de atividade com alertas que levam ao recurso.
2. **Kafka, tópico:** mensagens ao vivo com partição, offset, chave e valor; métricas de taxa e lag.
3. **RabbitMQ, fila:** prontas, sem ack, taxa; bindings; publicar e ler sem consumir.
4. **WireMock:** journal ao vivo; detalhe da requisição; "criar mock a partir desta requisição".

## 10. Stack técnica

| Área | Escolha |
|---|---|
| Linguagem backend | Java 25 (LTS) |
| Framework | Quarkus 3 (REST, SSE, SmallRye OpenAPI, Health) |
| Docker | `docker-java` + transporte httpclient5 |
| AWS | AWS SDK v2 com `url-connection-client`, clientes criados em runtime (ADR 0008) |
| Kafka | `kafka-clients` (AdminClient, Consumer, Producer) |
| RabbitMQ | `amqp-client` + API HTTP de management |
| WireMock | API admin HTTP do WireMock |
| UI | React 19, TypeScript estrito, Vite |
| Roteamento e dados | TanStack Router, TanStack Query, TanStack Table, TanStack Virtual |
| Componentes | shadcn/ui (Radix), Tailwind CSS v4, lucide-react |
| Editor | CodeMirror 6 |
| Gráficos | sparklines em SVG próprio (sem biblioteca de gráficos na 1.0) |
| i18n | i18next |
| Servir a UI | Quarkus Quinoa (build da UI dentro do Maven) |
| Lint/format Java | Spotless (google-java-format) |
| Lint/format TS | Biome |
| Imagem | `eclipse-temurin:25-jre` (JVM), multi-arch amd64/arm64 |

## 11. Testes

TDD como padrão: o teste vem antes do código.

| Nível | Ferramentas | O que cobre |
|---|---|---|
| Unidade (Java) | JUnit 5, AssertJ | domínio, validação do yaml, reconciliação (com um Docker falso em memória) |
| Arquitetura | ArchUnit | camadas, isolamento entre módulos, núcleo sem serviços |
| Integração | Testcontainers com as imagens reais | cada módulo contra o seu serviço; o orquestrador contra um Docker real |
| API | RestAssured | contratos HTTP, problem+json, segurança local |
| Contrato | diff do OpenAPI | mudanças incompatíveis na API |
| Unidade (UI) | Vitest, Testing Library, MSW | componentes e telas com a API simulada |
| Visual e a11y | Storybook + addon a11y | estados dos componentes; contraste nos dois temas |
| Ponta a ponta | Playwright | `docker run` da imagem construída + fluxos principais de cada serviço |

Comandos de um passo para o contribuidor: `./mvnw verify` (tudo exceto e2e) e `./mvnw verify -Pe2e`.

## 12. Projeto aberto: documentação e processo

### Arquivos na raiz

- `README.md`: o que é, GIF do console, comando de uso, serviços suportados, links.
- `LICENSE`: Apache-2.0 (permite uso comercial, inclui concessão de patentes, padrão em ferramentas de infraestrutura).
- `CONTRIBUTING.md`: ambiente de desenvolvimento, como rodar testes, convenções, **guia "como adicionar um serviço"**.
- `CODE_OF_CONDUCT.md`: Contributor Covenant 2.1.
- `SECURITY.md`: modelo de ameaça (socket do Docker, só localhost) e como reportar.
- `CHANGELOG.md`: gerado pelo release-please.
- `.github/`: templates de issue (bug, serviço novo, melhoria) e de PR; `CODEOWNERS`.

### `docs/`

- `architecture.md`: arc42 resumido com diagramas C4 em Mermaid.
- `adr/`: decisões no formato MADR. As primeiras: 0001 plano de controle com socket do Docker; 0002 Java + Quarkus; 0003 SPA React sobre OpenAPI; 0004 SSE para dados ao vivo; 0005 módulos de serviço; 0006 direção visual Workbench; 0007 Apache-2.0.
- `design-system.md`.
- `configuration.md`: referência do `stackemu.yaml`, gerada a partir do JSON Schema.
- `services/<id>.md`: o que cada serviço suporta e as limitações conhecidas.
- Site de documentação com **Starlight** (Astro) depois da 1.0, escolhido por ter suporte nativo a vários idiomas; até lá, Markdown no repositório.

### Idiomas da documentação

- **Inglês é a fonte; português do Brasil é tradução completa da documentação de uso:** `README`, primeiros passos, `configuration.md`, `services/*`, `SECURITY.md`, `CONTRIBUTING.md`.
- Estrutura: `README.md` + `README.pt-BR.md` na raiz; `docs/en/…` e `docs/pt-BR/…` com os mesmos caminhos. Cada página tem um link para a outra língua no topo.
- ADRs, `architecture.md` e `design-system.md` ficam só em inglês: são documentos de quem mantém o código, mudam com ele, e duplicá-los multiplicaria o risco de ficarem desatualizados.
- Um teste no CI falha se uma página em inglês não tem a correspondente em pt-BR, e avisa (sem falhar) quando a inglesa foi alterada depois da tradução.
- Um PR que muda a documentação em inglês atualiza a tradução no mesmo PR, ou abre uma issue com o rótulo `translation`.

### Processo

- Conventional Commits; branches curtas; PR com revisão.
- GitHub Actions: build e testes em cada PR; e2e; imagem multi-arch publicada no GHCR em cada release; SBOM e assinatura da imagem com cosign.
- Renovate para dependências e para os digests das imagens dos serviços.
- Versionamento semântico; a 1.0 congela o esquema v1 do yaml e a API v1.

## 13. Marcos

| Marco | Conteúdo | Pronto quando |
|---|---|---|
| **M0 · Fundação** | repositório, docs da raiz, ADRs, CI, design system e Storybook, núcleo, orquestrador Docker, yaml v1, visão geral, segurança local | `docker run` sobe o StackEmu, lê o yaml, mostra a visão geral sem serviços; CI verde |
| **M1 · AWS** | módulo AWS completo (S3, SQS, SNS, DynamoDB), portado do protótipo para a nova arquitetura | paridade com o protótipo + e2e |
| **M2 · Kafka** | primeiro serviço "vivo": SSE, `LiveTable`, grupos de consumidores | e2e de produzir/consumir/lag |
| **M3 · RabbitMQ** | filas, exchanges, bindings, publicar e ler | e2e |
| **M4 · WireMock** | journal ao vivo, mocks, criar mock a partir de requisição | e2e |
| **1.0** | polimento, docs completas (en + pt-BR), imagem assinada no GHCR, anúncio | checklist de release |
| **1.1 · Externos** | modo `external` para os quatro serviços, somente leitura por padrão | e2e contra um serviço de outro contêiner que o StackEmu não criou |

M2 vem logo depois do M1 porque é o Kafka que testa de verdade o contrato de módulos e o fluxo ao vivo; se o contrato estiver errado, descobrimos cedo.

## 14. O que levamos do protótipo

- O modelo de `stackemu.yaml` com recursos declarados, criados de forma idempotente e com desfazer em caso de falha.
- O modelo de falhas (`FailureKind`), que vira os `type` do problem+json.
- O conversor JSON ↔ DynamoDB com as tags de tipo.
- Os testes de arquitetura e a disciplina hexagonal.
- PT/EN, temas e a regra de nunca mostrar operação não suportada.
- O que não levamos: o CLI nativo (vira opcional, pós-1.0), os templates Qute, o CSS próprio, o htmx.

## 15. Decisões que ficam com quem constrói

- Nomes exatos de classes e pacotes dentro do padrão da seção 6.
- A forma do manifesto de serviços no frontend.
- Detalhes do cache e da invalidação no TanStack Query.
- Escolha entre Starlight e MkDocs Material quando o site for feito.

## 16. Decisões tomadas por mim (Claude), para conferência

Você delegou as decisões técnicas e de produto; estas são as que eu tomei sem perguntar:

1. **Repositórios:** renomear o atual para `ERF88/stackemu-prototype` e arquivá-lo; criar um novo `ERF88/stackemu`, para o projeto público ficar com o nome curto. Nada disso é feito sem o seu ok.
2. **Licença Apache-2.0.**
3. **Porta do console 7070** (a 8080 vive ocupada pela aplicação do dev).
4. **Documentação de uso em inglês e português do Brasil** (inglês como fonte); documentos internos de manutenção só em inglês; interface em inglês e português. Este documento de design fica em português por ser de planejamento.
5. **Imagem JVM** na 1.0; imagem nativa (GraalVM) fica como otimização futura.
6. **CI no GitHub Actions** desde o M0, por ser um projeto aberto a contribuições.
7. **Ícones públicos dos serviços** (Simple Icons, AWS Architecture Icons), num registro único e trocável, com aviso de não afiliação.
8. **Kafka logo após AWS** (M2), para validar cedo o contrato de módulos.
9. **Arquivos do projeto entregues pela API dos serviços**, nunca montados, para funcionar igual em Linux, macOS e Windows/WSL.
10. **Navegador de mensagens do Kafka sem grupo de consumidores**, para não interferir na aplicação.
11. **Esquema do yaml publicado no próprio repositório**, sem depender de um domínio próprio por enquanto.
12. **Serviços externos na 1.1**, somente leitura por padrão, com o contrato preparado desde o M0.
