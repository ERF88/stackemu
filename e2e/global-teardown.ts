import { rmSync } from "node:fs";
import { resolve } from "node:path";
import { removeStacks } from "./docker";
import { LABEL, PROJECTS } from "./stacks";

export default function globalTeardown() {
  removeStacks(LABEL, PROJECTS);
  rmSync(resolve("fixtures/.run"), { recursive: true, force: true });
}
