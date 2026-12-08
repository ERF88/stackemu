# 0006. The Workbench visual direction

- Status: accepted
- Date: 2026-12-07

## Context and problem

The console mixes very different services; it should feel like one tool, stay readable for long
sessions, and make state obvious.

## Options considered

- **Graphite:** dark and dense.
- **Workbench:** light, neutral, indigo accent.
- **Signal:** gradients and a strong color per service.

## Decision

**Workbench, with Signal's per-service color used only for orientation.** Indigo means action,
the service color means where you are, green, amber and red mean state, everything else is
neutral. Details in [design-system.md](../design-system.md).

## Consequences

- Good: calm, data-first screens; one skeleton for every service; both themes from the same tokens.
- Bad: less visual identity per service than Signal; brand recognition rests on the marks and names.
