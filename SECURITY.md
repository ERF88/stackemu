# Security

[Português (Brasil)](SECURITY.pt-BR.md)

## What StackEmu can do on your machine

StackEmu starts services next to itself through the Docker socket you mount
(`-v /var/run/docker.sock:/var/run/docker.sock`). **Access to that socket is equivalent to root
on the host**: anything that controls StackEmu could start any container with any mount. This is
the same trust you give Testcontainers or any tool that runs containers for you. Run StackEmu
only on your development machine and only images you trust.

## How StackEmu limits that exposure

- **Local only by default.** The documented command publishes the console and every service on
  `127.0.0.1`; nothing listens on your network unless you change `STACKEMU_BIND_ADDRESS` or the
  `-p` option yourself.
- **DNS rebinding protection.** Every request, including the UI's static files, must be addressed
  to `localhost`, `127.0.0.1` or `[::1]`; others get `403`. Add host names with
  `STACKEMU_ALLOWED_HOSTS` only when you know why.
- **Cross-site request protection.** Changes (`POST`, `PUT`, `PATCH`, `DELETE`) must send
  `Content-Type: application/json`, and a browser `Origin`, when present, must be the console's
  own.
- **Only its own containers.** StackEmu only touches containers, networks and volumes carrying the
  `dev.stackemu.project` label it sets.
- **No secrets in `stackemu.yaml`.** Development credentials are fixed and public (such as
  `guest/guest`). No telemetry, no account, nothing fetched from the internet at runtime except
  the service images Docker pulls.

## Supported versions

Security fixes go into the latest release. Before 1.0, only the latest milestone is supported.

## Reporting a vulnerability

Use GitHub's **private vulnerability reporting** on this repository (Security tab → "Report a
vulnerability"). Do not open a public issue. Include the version, how to reproduce it, and the
impact you see. You will get an answer within 7 days.
