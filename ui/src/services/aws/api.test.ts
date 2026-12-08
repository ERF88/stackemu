import { expect, it } from "vitest";
import { parseLossless } from "./api";

it("parseLosslessKeepsEveryDigitOfNumbers", () => {
  const text = '{"a":12345678901234567890.123,"b":[1,{"c":0.10}],"d":"x"}';

  expect(JSON.stringify(parseLossless(text))).toBe(
    '{"a":12345678901234567890.123,"b":[1,{"c":0.10}],"d":"x"}',
  );
  expect(JSON.stringify(parseLossless('{"id":"\u0061"}'))).toBe('{"id":"a"}');
});
