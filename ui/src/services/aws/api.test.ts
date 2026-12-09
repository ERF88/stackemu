import { describe, expect, it } from "vitest";
import { canonicalNumber, parseLossless, sameKey, type Table } from "./api";

it("parseLosslessKeepsEveryDigitOfNumbers", () => {
  const text = '{"a":12345678901234567890.123,"b":[1,{"c":0.10}],"d":"x"}';

  expect(JSON.stringify(parseLossless(text))).toBe(
    '{"a":12345678901234567890.123,"b":[1,{"c":0.10}],"d":"x"}',
  );
  expect(JSON.stringify(parseLossless('{"id":"\u0061"}'))).toBe('{"id":"a"}');
});

describe("keys", () => {
  const table = {
    name: "t",
    status: "ACTIVE",
    itemCount: 0,
    partitionKey: { name: "id", type: "N" },
  } as Table;

  it("writes one canonical form for equal decimals", () => {
    for (const text of ["1", "1.0", "10E-1", "0.1e1", "001.000"]) expect(canonicalNumber(text)).toBe("1e0");
    expect(canonicalNumber("-12345678901234567890.1230")).toBe("-12345678901234567890123e-3");
    expect(canonicalNumber("0.000")).toBe("0");
  });

  it("treats 1 and 1.0 as the same number key but keeps big digits apart", () => {
    expect(sameKey(table, parseLossless('{"id":1.0,"x":1}'), parseLossless('{"id":1}'))).toBe(true);
    expect(
      sameKey(
        table,
        parseLossless('{"id":12345678901234567891}'),
        parseLossless('{"id":12345678901234567890}'),
      ),
    ).toBe(false);
  });
});
