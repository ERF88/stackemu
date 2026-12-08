import { wcagContrast } from "culori";
import { describe, expect, it } from "vitest";
import { contrastPairs } from "./contrast-pairs";

describe("color tokens", () => {
  it.each(contrastPairs)("$theme $name meets $min:1", ({ fg, bg, min }) => {
    expect(wcagContrast(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});
