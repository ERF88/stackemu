import { expect, it } from "vitest";
import { formatPayload } from "./payload-format";

it("re-indents valid JSON with two spaces", () => {
  expect(formatPayload('{"a":1,"b":[true]}', "json")).toEqual({
    ok: true,
    value: '{\n  "a": 1,\n  "b": [\n    true\n  ]\n}',
  });
});

it("reports the parser message for invalid JSON", () => {
  const result = formatPayload("{nope", "json");
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error).not.toBe("");
});

it("returns text and xml unchanged", () => {
  expect(formatPayload("  hello ", "text")).toEqual({ ok: true, value: "  hello " });
  expect(formatPayload("<a><b/></a>", "xml")).toEqual({ ok: true, value: "<a><b/></a>" });
});
