# Segurança

[English](SECURITY.md)

## O que o StackEmu pode fazer na sua máquina

O StackEmu sobe serviços ao lado dele pelo socket do Docker que você monta
(`-v /var/run/docker.sock:/var/run/docker.sock`). **Acesso a esse socket equivale a root no
host**: quem controla o StackEmu poderia subir qualquer contêiner com qualquer montagem. É a mesma
confiança que você dá ao Testcontainers ou a qualquer ferramenta que roda contêineres por você.
Rode o StackEmu só na sua máquina de desenvolvimento e só com imagens em que você confia.

## Como o StackEmu limita essa exposição

- **Só local por padrão.** O comando documentado publica o console e todos os serviços em
  `127.0.0.1`; nada escuta na sua rede, a menos que você mesmo mude `STACKEMU_BIND_ADDRESS` ou a
  opção `-p`.
- **Proteção contra DNS rebinding.** Toda requisição, inclusive os arquivos estáticos da
  interface, precisa ser endereçada a `localhost`, `127.0.0.1` ou `[::1]`; as demais recebem `403`.
  Acrescente nomes de host com `STACKEMU_ALLOWED_HOSTS` só quando souber por quê.
- **Proteção contra requisições de outros sites.** Alterações (`POST`, `PUT`, `PATCH`, `DELETE`)
  precisam enviar `Content-Type: application/json`, e o `Origin` do navegador, quando presente,
  precisa ser o do próprio console.
- **Só os próprios contêineres.** O StackEmu só mexe em contêineres, redes e volumes com o rótulo
  `dev.stackemu.project` que ele mesmo define.
- **Sem segredos no `stackemu.yaml`.** As credenciais de desenvolvimento são fixas e públicas
  (como `guest/guest`). Sem telemetria, sem conta, nada baixado da internet em tempo de execução,
  exceto as imagens dos serviços que o Docker baixa.

## Versões suportadas

Correções de segurança entram na versão mais recente. Antes da 1.0, só o marco mais recente é
suportado.

## Como reportar uma vulnerabilidade

Use o **relato privado de vulnerabilidades** do GitHub neste repositório (aba Security →
"Report a vulnerability"). Não abra uma issue pública. Informe a versão, como reproduzir e o
impacto observado. Você recebe uma resposta em até 7 dias.
