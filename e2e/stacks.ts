/** One StackEmu container per fixture project, each on its own local port. */
export const stacks = {
  missing: { fixture: "missing", url: "http://localhost:17071" },
  invalid: { fixture: "invalid", url: "http://localhost:17072" },
  empty: { fixture: "empty", url: "http://localhost:17073" },
} as const;

export const LABEL = "dev.stackemu.e2e=true";
