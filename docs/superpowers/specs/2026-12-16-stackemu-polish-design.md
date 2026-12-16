# Rodada de acabamento antes do M4

Design curto. Origem: a validação completa das telas de 2026-12-16 e as ressalvas menores do M3.
Spec de referência: [2026-12-07-stackemu-platform-design.md](2026-12-07-stackemu-platform-design.md).

## Por quê

O StackEmu vai para a mão de outras pessoas antes de ganhar o WireMock. Quem usa percebe primeiro o
acabamento: uma mensagem de erro em inglês numa tela em português, um recurso recém-criado que não abre,
um texto "Remove as 1 mensagens". Esta rodada corrige o que a pessoa vê, sem recurso novo.

## Objetivos

1. **Erros na língua da tela.** Toda falha mostrada na interface começa com uma frase traduzida pelo tipo
   do problema (`service-not-ready`, `not-found`, `conflict`, `invalid-request`, `service-unreachable`,
   `service-error`, `forbidden`, `unsupported`, `failed`), seguida do detalhe que o servidor mandou.
   Tipo desconhecido ou erro sem tipo: só o detalhe, como hoje.
2. **Corpo malformado explica o que houve.** Um corpo que não é JSON válido recebe 400 `invalid-request`
   com o detalhe "The request body is not valid JSON", em vez de "HTTP 400 Bad Request". Um JSON com
   formato errado (um número onde se espera texto, uma lista no lugar de um objeto), que hoje recebe 400
   sem corpo nenhum, recebe o mesmo problem+json dizendo o campo que falhou.
3. **Criar abre o que foi criado.** Em AWS (bucket, fila, tópico, tabela), Kafka (tópico) e RabbitMQ
   (fila, exchange), o diálogo de criar fecha e a tela navega até o recurso novo.
4. **O "+" diz o que cria.** O nome acessível do botão de criar de cada grupo do trilho é o título do
   diálogo que ele abre ("Criar bucket", "Criar fila", "Criar tópico", "Criar exchange"), não "Criar Filas".
5. **Ressalvas do M3 que quem usa percebe:**
   - o texto de esvaziar fila trata singular e plural ("Remove a 1 mensagem pronta");
   - a lista de exchanges se atualiza sozinha, como a de filas;
   - no Publicar, chaves de cabeçalho são aparadas, chaves repetidas ficam marcadas como inválidas e o
     envio fica bloqueado, e expiração negativa é recusada antes de enviar;
   - o erro de remover um binding some quando a lista muda;
   - o diálogo de adicionar binding mostra que está carregando enquanto a lista de exchanges ou filas
     não chegou.

## Fora do escopo

- Traduzir o texto que vem dos serviços (mensagens do RabbitMQ, do Kafka, da AWS). Ele continua em
  inglês, como complemento da frase traduzida.
- As ressalvas do M3 que são só de testes ou de código interno.
- WireMock (M4), modo externo (1.1), assinatura da imagem e anúncio (1.0).

## Abordagens

- **Traduzir pelo tipo na interface (escolhida).** A interface já recebe o tipo em todo erro
  (`problemKind`). Um mapa tipo → frase em `en.json` e `pt-BR.json` resolve todos os serviços de uma
  vez, sem mudar a API.
- **Servidor manda chave de mensagem e argumentos**, como a atividade já faz (`messageKey`, `args`).
  Traduziria tudo, mas exige uma chave por erro em quatro módulos e não alcança o texto que vem dos
  próprios serviços. Custo alto para pouco a mais.
- **Servidor traduz pelo `Accept-Language`.** Põe i18n no backend, que hoje não tem nenhuma, e duplica
  os textos.

Decisão minha (Claude): a primeira. É a menor mudança que deixa toda tela na língua escolhida.

## Restrições

- Mesmos padrões das telas atuais (`MutationError`, `ConfirmDialog`, `ServiceLayout`); nenhuma
  dependência nova.
- Todo texto novo em `en.json` e `pt-BR.json`; stories atualizadas e passando no a11y.
- Os e2e existentes continuam passando; os que mudarem de texto são ajustados.

## O que fica com quem constrói

- A redação exata das frases por tipo, curta e sem jargão.
- Onde fica o mapa de tradução (perto de `toProblem` é o natural).
- Como cada diálogo de criar obtém o caminho do recurso novo (os módulos já têm `queuePath`,
  `exchangePath` e equivalentes).
