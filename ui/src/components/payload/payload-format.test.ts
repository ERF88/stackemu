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
  if (!result.ok) expect(result.error).toMatch(/JSON|token|property/i);
});

it("returns text and xml unchanged", () => {
  expect(formatPayload("  hello ", "text")).toEqual({ ok: true, value: "  hello " });
  expect(formatPayload("<a><b/></a>", "xml")).toEqual({ ok: true, value: "<a><b/></a>" });
});

it("keeps numbers beyond double precision and duplicate keys exactly", () => {
  expect(formatPayload('{"big":12345678901234567890.123,"n":9007199254740993,"k":1,"k":2}', "json")).toEqual({
    ok: true,
    value: '{\n  "big": 12345678901234567890.123,\n  "n": 9007199254740993,\n  "k": 1,\n  "k": 2\n}',
  });
});

it("leaves string contents untouched", () => {
  // A string holding JSON punctuation, an escaped quote, an escaped backslash and non-ASCII letters.
  const str = String.raw`"a { , ] \" \\ é é"`;
  const text = `{"s":${str}}`;
  expect(formatPayload(text, "json")).toEqual({
    ok: true,
    value: `{\n  "s": ${text.slice(5, -1)}\n}`,
  });
});

it("keeps empty containers compact", () => {
  expect(formatPayload('{"a":{},"b":[ ]}', "json")).toEqual({
    ok: true,
    value: '{\n  "a": {},\n  "b": []\n}',
  });
});

it("indents nested containers and leaves a top-level scalar as it is", () => {
  expect(formatPayload('[{"a":[1,{"b":null}]}]', "json")).toEqual({
    ok: true,
    value: [
      "[",
      "  {",
      '    "a": [',
      "      1,",
      "      {",
      '        "b": null',
      "      }",
      "    ]",
      "  }",
      "]",
    ].join("\n"),
  });
  expect(formatPayload(" 42 ", "json")).toEqual({ ok: true, value: "42" });
  expect(formatPayload('"x y"', "json")).toEqual({ ok: true, value: '"x y"' });
});
