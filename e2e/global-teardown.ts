import { removeStacks } from "./docker";
import { LABEL } from "./stacks";

export default function globalTeardown() {
  removeStacks(LABEL);
}
