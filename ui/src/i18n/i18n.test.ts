import { describe, expect, it } from "vitest";
import en from "./en.json";
import { detectLanguage } from "./index";
import ptBR from "./pt-BR.json";

const flatten = (value: object, prefix = ""): Record<string, string> =>
  Object.fromEntries(
    Object.entries(value).flatMap(([key, child]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof child === "object" ? Object.entries(flatten(child, path)) : [[path, child]];
    }),
  );

describe("translations", () => {
  it("cover the same keys", () => {
    expect(Object.keys(flatten(ptBR)).sort()).toEqual(Object.keys(flatten(en)).sort());
  });

  it("have no empty values", () => {
    for (const [key, text] of Object.entries({ ...flatten(en), ...flatten(ptBR) }))
      expect(text.trim(), key).not.toBe("");
  });

  it("pick Portuguese for any pt browser language", () => {
    expect(detectLanguage(null, "pt-PT")).toBe("pt-BR");
    expect(detectLanguage(null, "de-DE")).toBe("en");
    expect(detectLanguage("en", "pt-BR")).toBe("en");
  });
});
