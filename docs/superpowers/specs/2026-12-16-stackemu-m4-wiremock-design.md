# M4 · WireMock

Design do marco M4. Spec de referência: [2026-12-07-stackemu-platform-design.md](2026-12-07-stackemu-platform-design.md)
(seções 5.2, 6.2, 7 "WireMock", 9 e 13).

## Por quê

A aplicação do dev quase sempre depende de alguma API HTTP de terceiros: pagamento, CEP, um serviço de outro
time. Hoje ele sobe um WireMock à parte, escreve os mappings em JSON à mão e descobre pelo log da própria
aplicação que uma chamada não bateu com nenhum mock. O M4 põe o WireMock no mesmo `stackemu.yaml` e no mesmo
console dos outros serviços: o dev vê ao vivo o que a aplicação chamou, enxerga na hora o que ficou sem
resposta e transforma essa requisição num mock com um clique.

Pronto quando: os objetivos abaixo funcionam no console e um e2e cobre o ciclo "requisição sem match → criar
mock a partir dela → a mesma requisição passa a bater".

## Objetivos

1. **Serviço WireMock no yaml.** `services.wiremock` liga o serviço (imagem oficial `wiremock/wiremock`,
   fixada por digest, porta padrão 8089 no host, override `port`/`image` como os demais). O bloco de conexão
   mostra a URL base (`http://localhost:8089`).
2. **Pasta de mocks declarada.** `services.wiremock.mappings: ./wiremock` aponta uma pasta do projeto com
   `mappings/` e `__files/`. Depois que o serviço fica `ready`, o StackEmu lê os arquivos e os entrega pela API
   admin; a pasta nunca é montada no contêiner (spec 6.2).
3. **Journal ao vivo.** Lista das requisições recebidas, mais nova primeiro, atualizada por SSE: hora,
   método, URL, status da resposta e se bateu com um mock. As sem match ficam destacadas, e um filtro mostra
   só elas. Ações: pausar a atualização e limpar o journal.
4. **Detalhe da requisição.** Requisição (método, URL, cabeçalhos, corpo) e resposta (status, cabeçalhos,
   corpo), mais um link para o mock que respondeu, quando houver.
5. **Mocks.** Listar, criar, editar e apagar. O editor tem duas abas sobre o mesmo mapping:
   - **Formulário** com os campos comuns: nome, método, tipo de casamento da URL (`url`, `urlPath`,
     `urlPattern`, `urlPathPattern`) e valor, status, cabeçalhos da resposta e corpo da resposta;
   - **JSON** com o mapping inteiro (CodeMirror, já na UI).
   Alternar entre as abas nunca perde campos: o formulário edita só os campos que conhece e preserva o resto
   (matchers de corpo, atraso, prioridade, `transformers`...). Quando o mapping usa algo que o formulário não
   mostra, o formulário avisa e aponta a aba JSON.
6. **Criar mock a partir de uma requisição.** No journal e no detalhe, a ação abre o editor de mock já
   preenchido com método e URL exata da requisição, status 200 e corpo vazio.
7. **Exportar.** Baixa todos os mocks num único JSON no formato de import do WireMock
   (`{"mappings": [...]}`), pronto para salvar na pasta do projeto.
8. **Visão geral e trilho.** O cartão do WireMock mostra o estado, a versão, o número de mocks e o de
   requisições sem match; o trilho leva às telas de requisições e de mocks.

## Regras

- **A pasta é semente, o console é bancada.** O projeto é montado só leitura (`/project:ro`); o que se edita
  no console vive no WireMock e não volta para a pasta. Para guardar no projeto: Exportar e salvar.
- **Import idempotente, a pasta vence (escolha do usuário).** Toda vez que o serviço fica `ready` (início ou
  reinício do StackEmu), os mappings da pasta são importados sobrescrevendo os de mesmo `id`
  (`duplicatePolicy: OVERWRITE`) e sem apagar os criados no console. Um mock da pasta editado no console volta
  ao que está no arquivo no próximo início; por isso o editor avisa, nos mocks que vieram da pasta, "este mock
  vem da pasta do projeto: exporte para não perder a edição". O StackEmu marca esses mocks na importação (por
  exemplo em `metadata`) para saber quais são. Mapping sem `id` no arquivo recebe
  um `id` derivado do caminho do arquivo e da posição dele no arquivo (UUID v3), para que importar de novo não
  duplique. Os arquivos de `__files/` são enviados com o mesmo caminho relativo.
- **Id derivado (decisão minha):** nome do UUID v3 = caminho relativo à pasta de mocks, com `/` como
  separador, + `#` + posição do mapping no arquivo (arquivo com um mapping só, sem `{"mappings": [...]}`, é a
  posição 0), num namespace fixo do StackEmu. Mappings com `id` no arquivo mantêm o deles.
- **Falha por arquivo.** Um arquivo com JSON inválido ou rejeitado pelo WireMock entra como falha no
  `ProvisionReport`, nomeado pelo caminho do arquivo, e os outros continuam. O serviço fica `degraded` com a
  falha no feed, como AWS, Kafka e RabbitMQ já fazem hoje (decisão minha: o mesmo comportamento dos outros
  serviços, sem mudar o orquestrador).
- **Persistência.** Com `persistence: true`, o WireMock sobe com `--root-dir` dentro do volume do serviço, e
  os mocks criados ou editados no console são gravados ali (`persistent: true`) e sobrevivem a reinícios. Os
  da pasta também ficam no volume, com o mesmo `id`, então reimportar não duplica. Sem persistência, um
  contêiner novo começa só com os mocks da pasta.
- **Journal limitado.** O WireMock sobe com um teto de entradas no journal (1000, decisão minha), com ou sem
  persistência, para não crescer sem fim numa sessão longa. O número de "sem match" do cartão é o que está
  no journal agora, não um total histórico.
- **Match e mock que respondeu** vêm do próprio journal do WireMock (`wasMatched` e `stubMapping.id`). Se o
  mock que respondeu foi apagado depois, o link leva à tela de "não encontrado" padrão.
- **Caminho dentro do projeto.** `mappings` é relativo à pasta do projeto e não pode sair dela (`../`
  recusado com erro de validação no caminho `services.wiremock.mappings`). Pasta inexistente é falha de
  recurso no feed, não derruba o serviço.
- **Corpos.** Corpo de texto aparece como texto (JSON formatado quando for JSON); corpo binário aparece como
  "binário, N bytes", como nas mensagens do Kafka e do RabbitMQ.

## Fora do escopo

- Gravação (record/playback), já adiada para depois da 1.0 pela spec.
- Near misses ("o mock mais parecido com esta requisição") e diff de matching.
- Cenários com estado (`scenarioName`) e webhooks como recursos próprios na UI; continuam editáveis pela aba
  JSON.
- Escrever de volta na pasta do projeto.
- Modo externo (1.1).

## Abordagens

- **Backend próprio sobre a API admin (escolhida).** Um módulo `services/wiremock` no molde do RabbitMQ:
  cliente HTTP para a API admin, endpoints REST do StackEmu no OpenAPI com erros em problem+json, journal por
  SSE e o provisionador que importa a pasta. O mapping trafega como o JSON do próprio WireMock de ponta a
  ponta; o backend não o interpreta, só repassa e traduz erros. O formulário é uma visão desse JSON na UI.
- **Repasse direto da API admin** (`/api/services/wiremock/admin/**`). Backend menor, mas os erros chegam
  crus, a API do StackEmu perde o contrato no OpenAPI e o journal ao vivo ainda pediria SSE no backend.
  Quebra o padrão dos outros serviços.
- **Modelo tipado completo no backend.** Classes Java para todo o mapping. Validação forte, mas replica o
  formato grande e mutável do WireMock, e qualquer campo não modelado se perde.

O usuário escolheu a primeira, e o formulário com aba JSON em vez de só JSON, porque "criar a partir da
requisição" fica mais claro com campos preenchidos.

## Decisões de como construir

- **Mudança no núcleo:** o provisionador hoje recebe só a conexão e o trecho do yaml
  (`Provisioner.provision(ServiceConnection, JsonNode)`). Ele passa a receber também a pasta do projeto, para
  resolver `./wiremock`. AWS, Kafka e RabbitMQ ignoram o novo dado.
- **Journal ao vivo:** o backend consulta o journal do WireMock a cada 1 s (requisições desde a última vista)
  e empurra as novas por SSE, como o tail do Kafka. A lista do SSE leva só o resumo; o detalhe é buscado por
  id.
- **Saúde:** verificação HTTP em `/__admin/health` na porta do serviço.
- **Admin no host:** a API admin do WireMock usa a mesma porta dos mocks, então fica acessível em
  `127.0.0.1:8089/__admin`, como o resto do StackEmu, só no localhost.

## Restrições

- Mesmos padrões dos módulos e telas atuais: arquitetura hexagonal com testes de arquitetura, problem+json com
  os tipos existentes, `ServiceLayout`, `LiveTable`, `MutationError`, `ConfirmDialog`, criar navega até o
  recurso criado.
- Nenhuma dependência nova no backend além do que o JDK e o Quarkus já dão (cliente HTTP do JDK + Jackson,
  como o cliente de management do RabbitMQ). Nenhuma na UI.
- Todo texto em `en.json` e `pt-BR.json`; stories com a11y passando; WCAG 2.2 AA.
- O esquema do yaml (`schema/stackemu-v1.json`) é regenerado e o teste de divergência continua verde.
- README, getting-started (en + pt-BR) e `examples/` ganham o WireMock; o README tira o "chega no M4".
- e2e no molde dos anteriores (fixture própria com projeto e porta próprios para não colidir com um WireMock
  do dev): import da pasta, journal com requisição com e sem match, criar mock a partir da requisição, editar
  pelo formulário e apagar.

## O que fica com quem constrói

- Versão exata da imagem `wiremock/wiremock` (uma 3.x atual, cujo journal aceita `since`) e o digest; o
  cursor do poll do journal e como ele se recupera depois de limpar o journal ou reiniciar o serviço.
- A forma exata do novo parâmetro do provisionador (parâmetro a mais ou um objeto de contexto).
- Os endpoints REST do StackEmu para mocks e requisições e o formato do resumo do journal.
- O layout das telas de requisições, detalhe e mock, seguindo os mockups aprovados (spec 9.4) e o padrão de
  lista + detalhe dos outros serviços.
- O ícone do serviço: não há entrada no Simple Icons (`ui/src/brand/README.md`); usar uma marca própria.
