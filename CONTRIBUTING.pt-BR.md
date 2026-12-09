# Como contribuir

[English](CONTRIBUTING.md)

Obrigado por ajudar. Este guia leva você do clone a um build verde e depois explica como o código
está organizado e como adicionar um serviço.

## Preparar o ambiente

Você precisa de **Java 25**, **Node 24** e **Docker**. O Maven vem com o repositório (`./mvnw`).

```bash
git clone https://github.com/ERF88/stackemu.git && cd stackemu
./mvnw verify            # Java e UI: formatação, lint, tipos, testes unitários e de componentes
```

| Comando | O que roda |
|---|---|
| `./mvnw verify` | Tudo que não precisa de um daemon Docker, inclusive a UI |
| `./mvnw verify -DskipUi` | Só Java, para ciclos rápidos |
| `./mvnw spotless:apply` | Formata o Java (google-java-format) |
| `cd ui && npm run dev` | A UI em <http://localhost:5173>, encaminhando a API para `:7070` |
| `cd ui && npm run storybook` | O design system em <http://localhost:6006> |
| `cd ui && npm run test:stories` | Todas as histórias num navegador, falhando em violações de acessibilidade |
| `./mvnw verify -Pe2e` | Constrói a imagem e roda os testes Playwright de `e2e/` |
| `node tools/check-translations.mjs` | Confere se cada documento de uso tem o par em pt-BR |

### Testes que precisam de Docker

Os testes que falam com um daemon Docker são pulados, a menos que `STACKEMU_DOCKER_TESTS=true`;
eles usam `DOCKER_HOST` como a CLI do Docker. A suíte e2e lê `E2E_DOCKER` (o comando do Docker,
padrão `docker`) e `E2E_FIXTURES_HOST_DIR` (a pasta de fixtures como o daemon a enxerga). Com o
Docker no WSL e o repositório no Windows:

```bash
STACKEMU_DOCKER_TESTS=true DOCKER_HOST=tcp://127.0.0.1:2375 ./mvnw verify   # daemon exposto em localhost
E2E_DOCKER="wsl.exe -e docker" E2E_FIXTURES_HOST_DIR=/mnt/c/caminho/para/stackemu/e2e/fixtures ./mvnw verify -Pe2e
```

Duas coisas a saber ao rodar isso no Windows:

- O WSL desliga quando nenhum processo do Windows o usa, e leva junto o daemon e os contêineres
  de teste. Mantenha-o acordado durante toda a execução, por exemplo com
  `wsl.exe -e sleep 1800 &` em outro shell antes.
- O Git Bash converte `/mnt/c/...` em um caminho do Windows. Exclua só essa variável da
  conversão com `MSYS2_ENV_CONV_EXCL='E2E_FIXTURES_HOST_DIR'` antes do comando acima. Não use
  `MSYS_NO_PATHCONV=1`: ele desliga toda a conversão e quebra o `./mvnw`.

### Arquivos gerados

`schema/stackemu-v1.json`, `openapi/openapi.json`, `ui/src/api/schema.d.ts` e as tabelas de
`docs/*/configuration.md` são gerados e conferidos por testes. Depois de mudar a API ou a
configuração de um módulo, gere-os de novo:

```bash
./mvnw test -DupdateSnapshots=true
cd ui && npm run gen:api
```

## Como o código está organizado

| Módulo | Contém | Pode depender de |
|---|---|---|
| `core` | Configuração, o contrato `ServiceModule`, reconciliação, orquestração, eventos | Nenhum dos outros; sem framework |
| `runtime-docker` | O adaptador da Docker Engine e a verificação de saúde | `core` |
| `app` | Quarkus: API REST, fluxo de eventos, segurança local, serve a UI | `core`, `runtime-docker` (o pacote `api` nunca chega ao Docker) |
| `ui` | SPA React, design system, Storybook | O documento OpenAPI |
| `e2e` | Playwright contra a imagem construída | A imagem |

O `ArchitectureTest` garante essas regras. Veja [docs/architecture.md](docs/architecture.md) (em inglês).

## Convenções

- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/pt-br/) (`feat:`,
  `fix:`, `docs:`, `build:`…); as notas de versão são geradas a partir deles.
- **Teste primeiro:** uma mudança vem com o teste que falha sem ela.
- **Todo texto visível da UI** passa pelo i18n, em `en.json` e `pt-BR.json`.
- **Documentação:** uma mudança num documento de uso em inglês atualiza o par em pt-BR no mesmo
  pull request, ou abre uma issue com o rótulo `translation`.
- **Decisões** que mudam a arquitetura ganham um ADR em `docs/adr/`.

## Adicionar um serviço

Um serviço é um módulo Maven e uma pasta na UI; o núcleo nunca o conhece pelo nome.

1. Crie `services/<id>/` com uma classe que implementa `ServiceModule`:
   - `descriptor()`: id (`^[a-z][a-z0-9-]*$`), nome de exibição, cor, imagem, portas (cada uma
     com uma porta padrão no host), ambiente, volumes e a verificação de saúde (HTTP ou TCP).
   - `configSchema()`: o JSON Schema de `services.<id>` no `stackemu.yaml`, com `description` e
     `x-description-pt-BR` em cada propriedade.
   - `provisioner()`: cria os recursos declarados de forma idempotente; relata falhas em vez de
     lançar exceções.
   - `connections(ServiceConnection)`: o que a aplicação do desenvolvedor precisa (endpoint,
     bootstrap servers, URL), como entradas `ConnectionInfo`.
2. Torne-a um bean CDI; a plataforma descobre todo `ServiceModule` no classpath.
3. Adicione a UI em `ui/src/services/<id>/` e a marca em `ui/src/brand/services.ts`.
4. Gere de novo o schema, o documento OpenAPI e a referência de configuração.

`services/aws` é um exemplo completo: módulo, provisionador, adaptador REST e a UI em
`ui/src/services/aws/`.

## Pull requests

Mantenha-os pequenos e focados, explique o porquê e garanta que `./mvnw verify` passa. Ao
contribuir, você concorda em licenciar seu trabalho sob a Apache License 2.0 e em seguir o
[código de conduta](CODE_OF_CONDUCT.md).
