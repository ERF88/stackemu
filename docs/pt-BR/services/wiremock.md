# WireMock

[English](../../en/services/wiremock.md)

O StackEmu executa o WireMock a partir da imagem oficial `wiremock/wiremock` para fazer o papel das
APIs HTTP que a sua aplicação chama. Ele importa os mocks que você guarda no projeto, mostra ao vivo
cada requisição que o WireMock recebe e permite criar, editar, excluir e exportar mocks pelo console.

## Configure

```yaml
version: 1
project: shop
services:
  wiremock:
    mappings: ./wiremock
```

`mappings` é opcional. É uma pasta relativa ao diretório do projeto (não absoluta e sem segmentos
`..`) com o layout habitual do WireMock:

```text
wiremock/
  mappings/
    hello.json          # um mapping, ou {"mappings": [...]}
    orders/create.json  # subpastas também são lidas
  __files/
    hello.json          # corpos que os mappings indicam com "bodyFileName"
```

Um mapping que aponta para um arquivo de corpo:

```json
{
  "name": "Hello",
  "request": { "method": "GET", "urlPath": "/hello" },
  "response": { "status": 200, "headers": { "Content-Type": "application/json" }, "bodyFileName": "hello.json" }
}
```

Um mapping sem `id` recebe um estável, derivado do arquivo e da posição, então importar a mesma
pasta de novo nunca duplica nada. Um arquivo que não é JSON válido, ou um mapping que o WireMock
recusa, é reportado com o seu caminho e o serviço aparece como degradado; os outros arquivos são
importados normalmente. Todos os campos estão na [referência de configuração](../configuration.md).

## A pasta é a semente, o console a bancada

- Os mocks da pasta são importados a cada início, e a pasta vence:
  uma edição feita no console num mock da pasta dura até a próxima importação. Esses mocks trazem o
  selo "From the project folder" (da pasta do projeto).
- Os mocks que você cria no console ficam guardados pelo WireMock e sobrevivem a reinícios enquanto
  `persistence` estiver ligada (o padrão), no volume `stackemu-<project>-wiremock`.
- O StackEmu nunca escreve na pasta do seu projeto. Para guardar o que você montou no console, use
  **Export** e coloque o `wiremock-mappings.json` baixado na pasta `mappings/`. A exportação deixa
  de fora o controle interno do StackEmu, então é JSON puro do WireMock.

## O que o console faz

- **Requests (requisições):** cada requisição recebida pelo WireMock, ao vivo, com hora, método,
  URL, status e se algum mock casou. As sem correspondência ficam destacadas e contadas, e
  **Only unmatched** deixa só elas. Dá para pausar o fluxo e limpar o journal. Uma requisição abre
  com seus cabeçalhos e corpo, a resposta enviada pelo WireMock e um link para o mock que respondeu.
  Corpos binários aparecem como "binary, N bytes".
- **Create mock from this request:** a partir de uma requisição sem correspondência, abre o
  formulário com método e URL preenchidos.
- **Mocks:** a lista, com o status que cada um responde; criar, editar e excluir. O formulário cobre
  nome, método, URL (exata, caminho ou regex), status, cabeçalhos e corpo da resposta. O restante de
  um mapping (padrões de corpo, parâmetros de query, cabeçalhos da requisição, atrasos, prioridade,
  cenários, transformers) é preservado ao salvar pelo formulário, e o formulário diz quais partes
  não mostra. Edite-as na aba **JSON**.
- **Export:** baixa todos os mocks como JSON do WireMock.

## Conecte sua aplicação

| De onde | Endereço |
|---|---|
| Sua máquina (aplicação na IDE, um teste, a CLI) | `http://localhost:8089` |
| Um contêiner na rede do projeto, `stackemu-<project>` | `http://wiremock:8080` |

A porta do host segue `port:` em `wiremock`. O console a lista na visão geral como `wiremock.url`.

Uma aplicação executando em contêiner entra na rede do projeto e usa o endereço interno:

```bash
docker run --network stackemu-shop -e PAYMENTS_URL=http://wiremock:8080 my-app
```

A API administrativa do WireMock fica na mesma porta, em `/__admin`, por exemplo
`http://localhost:8089/__admin/mappings`. Ela é publicada apenas em `127.0.0.1`, como o resto do
StackEmu.

## Limitações

- Sem gravação e reprodução (record/playback), nem telas de near miss ou de diferenças de matching.
- Cenários e webhooks só podem ser editados na aba JSON.
- O journal guarda as últimas 1000 requisições.
- Nada é gravado de volta na pasta do projeto; use Export.
- HTTPS (porta 8443) e extensões do WireMock não são suportados.
