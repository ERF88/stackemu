# Configuration reference: `stackemu.yaml`

[Português (Brasil)](../pt-BR/configuration.md)

StackEmu reads `stackemu.yaml` from the project folder mounted at `/project`. Editors that support
JSON Schema can validate and complete it: the schema is served at
`http://localhost:7070/schema/v1.json` and kept in the repository as `schema/stackemu-v1.json`.

```yaml
# yaml-language-server: $schema=http://localhost:7070/schema/v1.json
version: 1
project: shop
persistence: true
services: {}
```

Every service also accepts `image` (to pin another image) and `port` (to publish on another host
port). Fields marked `*` are required.

<!-- generated:start -->
| Field | Type | Default | Description |
|---|---|---|---|
| `version` * | `1` |  | Configuration format version. Always 1. |
| `project` * | string |  | Project name: lower-case letters, digits, and hyphens. Names containers, networks, and volumes. |
| `services` | object |  | Services to run. A service is on when its key is present. |
| `persistence` | boolean | `true` | Keep service data in Docker volumes between runs. |
<!-- generated:end -->

This table is generated from the schema; do not edit it by hand.
