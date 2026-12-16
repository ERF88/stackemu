# Rodada de acabamento antes do M4 — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o que a pessoa vê na língua dela e sem arestas: erros traduzidos pelo tipo, corpo malformado
explicado, criar abre o recurso, o "+" com nome certo e as ressalvas do M3 que quem usa percebe.

**Architecture:** O servidor só muda no `ProblemMapper` (corpo malformado vira problem+json `invalid-request`).
Na interface, `toProblem` passa a antepor a frase traduzida do tipo, e assim todas as telas mudam de uma vez;
os diálogos de criar avisam o nome criado e o layout de cada serviço navega até ele.

**Tech Stack:** Java 25, Quarkus 3.40.1 (REST reativo, Jackson), React 19, TanStack Router/Query, i18next,
Vitest + MSW, Storybook, Biome.

**Spec:** [docs/superpowers/specs/2026-12-16-stackemu-polish-design.md](../specs/2026-12-16-stackemu-polish-design.md)

## Global Constraints

- Nenhuma dependência nova; seguir os padrões existentes (`MutationError`, `ConfirmDialog`, `ServiceLayout`).
- Todo texto novo existe em `ui/src/i18n/en.json` e `ui/src/i18n/pt-BR.json`; `node tools/check-translations.mjs` passa.
- Depois de cada tarefa de UI: `cd ui && npm run check && npm run typecheck && npm test -- --run && npm run test:stories` verde (rode `npx biome format --write src` antes do `check`).
- Depois da tarefa de servidor: `./mvnw -B verify` verde.
- Testes que comparam texto exato de erro e quebrarem pela frase nova são ajustados para o texto novo, não afrouxados.
- Commits Conventional Commits, só no nome do usuário, sem `Co-Authored-By` nem "Generated with".

## Review Focus

1. Erro sem `type` (falha de rede, `new Error(...)` criado na própria interface, como o "bucket não está vazio" do S3): a mensagem aparece sozinha, sem frase na frente e sem "undefined".
2. Tipo que a interface não conhece (`teapot`, ou um novo que o servidor passe a mandar): só o detalhe, sem chave de tradução crua ("problem.teapot") na tela.
3. Nome de recurso com `/`, `?`, `#` ou `%` criado pelo diálogo: a navegação abre a página certa (o nome vai como um segmento só, como nos links do trilho).
4. Cabeçalho do Publicar com espaços em volta da chave (" a " e "a"): conta como repetido e bloqueia o envio.
5. Remover um binding falha e outra pessoa remove o mesmo binding em seguida: a mensagem de erro some quando ele sai da lista.

Os itens 1, 2 e 3 ganham teste nas Tarefas 2 e 3; os itens 4 e 5 ganham teste na Tarefa 4.

---

### Task 1: Corpo malformado vira problem+json `invalid-request`

**Files:**
- Modify: `app/src/main/java/io/github/erf88/stackemu/app/api/ProblemMapper.java`
- Test: `app/src/test/java/io/github/erf88/stackemu/app/api/ProblemMapperTest.java`

**Interfaces:**
- Produces: corpo que não é JSON → 400 `urn:stackemu:problem:invalid-request`, `detail` = `The request body is not valid JSON`; JSON com tipo ou formato errado → 400 `invalid-request`, `detail` = `The request body has the wrong type at <caminho>` (caminho = nomes de campo e índices unidos por `.`, ex.: `name`, `headers.x`, `items.0`), ou `The request body has the wrong shape` quando o caminho é vazio; `kindOf(400)` passa a ser `invalid-request` (hoje `invalid`).

- [ ] **Step 1: Escrever os testes que falham.** Na classe `Failing` do teste, adicionar `@POST @Path("body") @Consumes(APPLICATION_JSON) public String body(Named named)` com `public record Named(String name, List<String> tags) {}`, e `@GET @Path("bad-request")` que lança `new BadRequestException("bad")`. Testes:

```java
@Test
void bodyThatIsNotJsonIsAnInvalidRequest() {
  given().contentType("application/json").body("{bad").post("/api/test-problems/body")
      .then().statusCode(400).contentType(startsWith("application/problem+json"))
      .body("type", equalTo("urn:stackemu:problem:invalid-request"))
      .body("detail", equalTo("The request body is not valid JSON"));
}

@Test
void bodyWithAWrongTypeNamesTheField() {
  given().contentType("application/json").body("{\"name\":[],\"tags\":[]}").post("/api/test-problems/body")
      .then().statusCode(400)
      .body("type", equalTo("urn:stackemu:problem:invalid-request"))
      .body("detail", equalTo("The request body has the wrong type at name"));
}

@Test
void bodyOfTheWrongShapeIsAnInvalidRequest() {
  given().contentType("application/json").body("[]").post("/api/test-problems/body")
      .then().statusCode(400)
      .body("type", equalTo("urn:stackemu:problem:invalid-request"))
      .body("detail", equalTo("The request body has the wrong shape"));
}

@Test
void aPlainBadRequestIsAnInvalidRequest() {
  given().get("/api/test-problems/bad-request")
      .then().statusCode(400).body("type", equalTo("urn:stackemu:problem:invalid-request"));
}
```

- [ ] **Step 2: Rodar e ver falhar.** `./mvnw -B -pl app -am test -Dtest=ProblemMapperTest -Dsurefire.failIfNoSpecifiedTests=false` → os 4 novos falham (`invalid` em vez de `invalid-request`, detail `HTTP 400 Bad Request`, corpo vazio nos dois de formato).

- [ ] **Step 3: Implementar.** Em `ProblemMapper`: um `@ServerExceptionMapper public Response json(JsonProcessingException e)` (Jackson; cobre `MismatchedInputException` e `JsonParseException`) e, em `web(...)`, quando a causa de um 400 for um `JsonProcessingException`, responder com a mesma tradução. Uma função privada `static String bodyProblem(JsonProcessingException e)` gera os três textos acima (`JsonParseException` → não é JSON; `MismatchedInputException` com `getPath()` vazio → formato; senão → tipo no caminho). `kindOf(400)` → `"invalid-request"`. Mapeadores do usuário têm prioridade sobre os do Quarkus; se o do Quarkus ainda responder, verifique com o teste qual exceção chega e trate-a.

- [ ] **Step 4: Rodar e ver passar.** Mesmo comando → todos os testes de `ProblemMapperTest` passam. Depois `./mvnw -B verify` → BUILD SUCCESS.

- [ ] **Step 5: Commit.**

```bash
git add app/src/main/java/io/github/erf88/stackemu/app/api/ProblemMapper.java app/src/test/java/io/github/erf88/stackemu/app/api/ProblemMapperTest.java
git commit -m "fix(app): answer a malformed request body with an invalid-request problem"
```

---

### Task 2: Erros começam com uma frase traduzida pelo tipo

**Files:**
- Modify: `ui/src/services/api.ts`, `ui/src/i18n/en.json`, `ui/src/i18n/pt-BR.json`
- Create: `ui/src/services/api.test.ts`
- Modify (só se quebrarem): testes que comparam o texto exato de um erro

**Interfaces:**
- Consumes: `problemKind(error)` (já existe em `api.ts`); a instância `i18n` de `@/i18n` (export default).
- Produces: `toProblem(error: unknown): string` mantém a assinatura e passa a devolver `"<frase> <detalhe>"` quando o tipo tem tradução em `problem.<tipo>`; senão, só o detalhe (como hoje). Nenhuma chamada muda.

Frases (decididas aqui; chave `problem.<tipo>`):

| tipo | en | pt-BR |
|---|---|---|
| `service-not-ready` | The service is not ready yet. | O serviço ainda não está pronto. |
| `not-found` | Not found. | Não encontrado. |
| `conflict` | It conflicts with what already exists. | Conflita com o que já existe. |
| `invalid-request` | Invalid request. | Requisição inválida. |
| `service-unreachable` | The service cannot be reached. | O serviço não responde. |
| `service-error` | The service reported an error. | O serviço informou um erro. |
| `forbidden` | Not allowed. | Não permitido. |
| `unsupported` | Not supported. | Não suportado. |
| `failed` | Something failed in StackEmu. | Algo falhou no StackEmu. |

- [ ] **Step 1: Escrever os testes que falham** em `ui/src/services/api.test.ts` (importe `@/i18n` e use `i18n.changeLanguage` para alternar):

```ts
it("putsTheTranslatedKindBeforeTheDetail", async () => {
  await i18n.changeLanguage("pt-BR");
  expect(toProblem({ type: "urn:stackemu:problem:conflict", detail: "Queue exists" }))
    .toBe("Conflita com o que já existe. Queue exists");
  await i18n.changeLanguage("en");
  expect(toProblem({ type: "urn:stackemu:problem:invalid-request", detail: "Name is blank" }))
    .toBe("Invalid request. Name is blank");
});
it("anUnknownKindShowsOnlyTheDetail", () => {
  expect(toProblem({ type: "urn:stackemu:problem:teapot", detail: "short and stout" })).toBe("short and stout");
});
it("anErrorWithoutAKindShowsItsMessage", () => {
  expect(toProblem(new Error("Bucket is not empty"))).toBe("Bucket is not empty");
  expect(toProblem("offline")).toBe("offline");
});
it("aKindWithoutDetailShowsOnlyThePhrase", () => {
  expect(toProblem({ type: "urn:stackemu:problem:not-found" })).toBe("Not found.");
});
```

- [ ] **Step 2: Rodar e ver falhar.** `cd ui && npx vitest run src/services/api.test.ts` → falham `putsTheTranslatedKindBeforeTheDetail` e `aKindWithoutDetailShowsOnlyThePhrase`.

- [ ] **Step 3: Implementar.** Em `toProblem`: calcular o detalhe como hoje (string vazia se o objeto tem tipo mas não tem `detail`/`message`); se `problemKind(error)` existe e `i18n.exists("problem." + kind)`, devolver a frase e o detalhe unidos por um espaço, sem espaço sobrando quando o detalhe é vazio. Adicionar o bloco `problem` aos dois JSON, na mesma posição.

- [ ] **Step 4: Rodar a suíte inteira** (Global Constraints). Testes que usam `getByText("<detalhe exato>")` em erros vindos de `problemResponse(...)` quebram: troque pelo texto completo novo (ex.: `"Invalid request. Queue name is invalid"`). Esperado: tudo verde; `node tools/check-translations.mjs` sem erro.

- [ ] **Step 5: Commit.**

```bash
git add ui/src
git commit -m "feat(ui): start every error with its kind in the chosen language"
```

---

### Task 3: Criar abre o recurso, e o "+" diz o que cria

**Files:**
- Modify: `ui/src/components/resource/ResourceList.tsx`, `ResourceList.stories.tsx`, `ResourceList.test.tsx`
- Modify: `ui/src/services/ServiceLayout.tsx`
- Modify: `ui/src/services/aws/AwsLayout.tsx`, `aws/CreateByNameDialog.tsx`, `aws/dynamodb/CreateTableDialog.tsx`, `aws/AwsLayout.test.tsx`
- Modify: `ui/src/services/kafka/KafkaLayout.tsx`, `kafka/topics/CreateTopicDialog.tsx`, `kafka/KafkaLayout.test.tsx`
- Modify: `ui/src/services/rabbitmq/RabbitLayout.tsx`, `rabbitmq/queues/CreateQueueDialog.tsx`, `rabbitmq/exchanges/CreateExchangeDialog.tsx`, `rabbitmq/RabbitLayout.test.tsx`
- Modify: stories dos diálogos alterados (nova prop), `ui/src/i18n/en.json`, `pt-BR.json` (remover `common.create`)

**Interfaces:**
- Produces:
  - `ResourceList` group: `create?: { label: string; onClick: () => void }` no lugar de `onCreate`; o botão "+" tem `aria-label={create.label}`.
  - `ServiceGroup` (em `ServiceLayout.tsx`): `create?: { label: string; onClick: () => void }` no lugar de `onCreate`, repassado ao `ResourceList`.
  - `export const resourcePath = (base: string, name: string) => \`${base}/${encodeURIComponent(name)}\`` em `ServiceLayout.tsx`, usado pelos links do trilho e pela navegação após criar.
  - Todo diálogo de criar (`CreateByNameDialog`, `CreateTableDialog`, `CreateTopicDialog`, `CreateQueueDialog`, `CreateExchangeDialog`) ganha a prop obrigatória `onCreated: (name: string) => void`, chamada depois de invalidar a lista e fechar o diálogo, com o nome enviado.
  - Cada layout passa `onCreated={(name) => navigate({ to: resourcePath(<base do grupo>, name) })}` e usa como `create.label` o mesmo texto do título do diálogo: `aws.s3.createBucket`, `aws.sqs.createQueue`, `aws.sns.createTopic`, `aws.dynamodb.createTable`, `kafka.topic.createTopic`, `rabbitmq.queue.create`, `rabbitmq.exchange.create`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `AwsLayout.test.tsx`: trocar os nomes `"Create S3 buckets"` → `"Create bucket"` e `"Create SQS queues"` → `"Create queue"`; no teste que cria o bucket `reports`, capturar `{ router }` de `renderWithProviders` e acrescentar `await waitFor(() => expect(router.state.location.pathname).toBe("/services/aws/s3/reports"))`.
  - `KafkaLayout.test.tsx`: novo `aCreatedTopicOpensItsPage` — MSW responde 201 ao `POST /api/v1/services/kafka/topics`; clicar `"Create topic"`, preencher o nome `orders`, enviar; esperar o pathname `/services/kafka/topics/orders`.
  - `RabbitLayout.test.tsx`: novo `aCreatedQueueOpensItsPageEvenWithASlashInItsName` — clicar `"Create queue"`, nome `a/b#1`, enviar; esperar o pathname `/services/rabbitmq/queues/a%2Fb%231`. E `theCreateButtonsAreNamedAfterWhatTheyCreate`: existem botões `"Create queue"` e `"Create exchange"`.
  - `ResourceList.test.tsx`: o "+" usa `create.label` como nome acessível.

- [ ] **Step 2: Rodar e ver falhar.** `cd ui && npx vitest run src/services/aws/AwsLayout.test.tsx src/services/kafka src/services/rabbitmq/RabbitLayout.test.tsx src/components/resource` → falham por nome do botão e por pathname.

- [ ] **Step 3: Implementar** conforme as Interfaces; `ServiceLayout` passa a montar `to` com `resourcePath`. Remover `common.create` dos dois JSON.

- [ ] **Step 4: Rodar a suíte inteira** (Global Constraints) → verde.

- [ ] **Step 5: Commit.**

```bash
git add ui/src
git commit -m "feat(ui): open what a create dialog made, and name each create button after it"
```

---

### Task 4: Ressalvas do M3 que quem usa percebe

**Files:**
- Modify: `ui/src/services/rabbitmq/api.ts` (`useExchanges`)
- Modify: `ui/src/services/rabbitmq/queues/QueuePage.tsx`, `QueuePage.test.tsx`
- Modify: `ui/src/services/rabbitmq/exchanges/ExchangePage.tsx`, `ExchangePage.test.tsx`
- Modify: `ui/src/services/rabbitmq/PublishDialog.tsx`, `PublishDialog.test.tsx`
- Modify: `ui/src/services/rabbitmq/queues/AddBindingDialog.tsx`
- Create: `ui/src/services/rabbitmq/queues/AddBindingDialog.test.tsx`
- Modify: `ui/src/i18n/en.json`, `pt-BR.json`

**Interfaces:**
- Consumes: `BindingInfo { exchange, queue, routingKey, propertiesKey }`; `MutationError` (que zera a mutação ao desmontar).
- Produces: nada que outra tarefa use.

Textos (decididos aqui):
- `rabbitmq.queue.purgeDescription_one` / `_other` (substituem `purgeDescription`, com `{{count}}`):
  en "Removes the {{count}} ready message. Unacknowledged messages stay." / "Removes the {{count}} ready messages. Unacknowledged messages stay."
  pt-BR "Remove a {{count}} mensagem pronta. As mensagens sem confirmação permanecem." / "Remove as {{count}} mensagens prontas. As mensagens sem confirmação permanecem."
- `rabbitmq.publish.duplicateHeader`: en "Two headers have the same key." / pt-BR "Dois cabeçalhos têm a mesma chave."
- `rabbitmq.bindings.loading`: en "Loading…" / pt-BR "Carregando…"

- [ ] **Step 1: Escrever os testes que falham.**
  - `QueuePage.test.tsx`: o teste de esvaziar com 12 continua esperando o texto plural; novo `purgeTextIsSingularForOneMessage` com a fila em `ready: 1` espera `"Removes the 1 ready message. Unacknowledged messages stay."`. Novo `anUnbindErrorGoesAwayWhenTheBindingLeavesTheList`: o DELETE de binding responde `problemResponse(404, "not-found", "Binding not found")`; clicar o remover, ver o `alert` com `"Binding not found"`; o GET seguinte da fila devolve a lista sem esse binding; esperar o `alert` sumir.
  - `ExchangePage.test.tsx`: o mesmo `anUnbindErrorGoesAwayWhenTheBindingLeavesTheList` na página da exchange.
  - `PublishDialog.test.tsx`: `repeatedHeaderKeysBlockSending` — duas linhas com chaves `"a"` e `" a "`: as duas entradas de chave ficam com `aria-invalid="true"`, aparece `"Two headers have the same key."` e o botão de publicar fica desabilitado. `headerKeysAreTrimmedWhenSent` — chave `" x-id "` valor `"1"` envia `headers: { "x-id": "1" }`. `aNegativeExpirationBlocksSending` — expiração `-1` deixa a entrada com `aria-invalid="true"` e o botão desabilitado.
  - `AddBindingDialog.test.tsx`: `showsLoadingWhileTheChoicesArrive` — com o GET de exchanges segurado (MSW com `delay("infinite")`), o `select` está desabilitado e tem a opção `"Loading…"`; depois de liberado, mostra as exchanges.

- [ ] **Step 2: Rodar e ver falhar.** `cd ui && npx vitest run src/services/rabbitmq` → falham os testes novos.

- [ ] **Step 3: Implementar.**
  - `useExchanges`: `refetchInterval: 5000`, como `useQueues`.
  - `QueuePage`: `t("rabbitmq.queue.purgeDescription", { count: data.summary.ready })`.
  - `QueuePage` e `ExchangePage`: renderizar `<MutationError mutation={unbind} />` só enquanto `unbind.variables` ainda está em `data.bindings` (mesmos `exchange`, `queue` e `propertiesKey`); ao sair da lista, o componente desmonta e zera a mutação.
  - `PublishDialog`: enviar `header.key.trim()`; chaves aparadas e não vazias que se repetem marcam as entradas de chave com `aria-invalid`, mostram `duplicateHeader` em um `<p className="text-danger text-sm">` e desabilitam o envio; expiração preenchida e negativa marca `aria-invalid` e desabilita o envio, como a prioridade já faz.
  - `AddBindingDialog`: enquanto a lista do lado a escolher está `isPending`, o `select` fica `disabled` e a primeira opção diz `rabbitmq.bindings.loading`.

- [ ] **Step 4: Rodar a suíte inteira** (Global Constraints) → verde.

- [ ] **Step 5: Commit.**

```bash
git add ui/src
git commit -m "fix(ui): plural purge text, live exchanges, safer publish headers, and binding feedback"
```

---

## Verificação final

- `./mvnw -B verify` verde.
- e2e completo (`./mvnw -B verify -Pe2e`, com a demo parada para liberar as portas) verde; um e2e que compare o texto exato de um erro é ajustado para o texto novo.
