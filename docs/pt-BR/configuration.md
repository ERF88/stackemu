# Referência de configuração: `stackemu.yaml`

[English](../en/configuration.md)

O StackEmu lê o `stackemu.yaml` da pasta do projeto montada em `/project`. Editores com suporte a
JSON Schema validam e completam o arquivo: o schema é servido em
`http://localhost:7070/schema/v1.json` e fica no repositório como `schema/stackemu-v1.json`.

```yaml
# yaml-language-server: $schema=http://localhost:7070/schema/v1.json
version: 1
project: shop
persistence: true
services: {}
```

Todo serviço também aceita `image` (para fixar outra imagem) e `port` (para publicar em outra
porta do host). Campos marcados com `*` são obrigatórios.

<!-- generated:start -->
| Campo | Tipo | Padrão | Descrição |
|---|---|---|---|
| `version` * | `1` |  | Versão do formato de configuração. Sempre 1. |
| `project` * | string |  | Nome do projeto: letras minúsculas, dígitos e hífens. Dá nome a contêineres, redes e volumes. |
| `services` | object |  | Serviços a executar. Um serviço fica ligado quando sua chave está presente. |
| `persistence` | boolean | `true` | Mantém os dados dos serviços em volumes Docker entre execuções. |
<!-- generated:end -->

Esta tabela é gerada a partir do schema; não a edite à mão.
