import { describe, expect, it } from "vitest";
import { formatConnections } from "./format-connections";

const items = [
  { key: "aws.endpoint", label: "AWS endpoint", value: "http://localhost:4566" },
  { key: "kafka.bootstrap-servers", label: "Kafka", value: "localhost:9092" },
];

describe("formatConnections", () => {
  it("writes environment variables", () => {
    expect(formatConnections(items, "env")).toBe(
      "AWS_ENDPOINT=http://localhost:4566\nKAFKA_BOOTSTRAP_SERVERS=localhost:9092",
    );
  });

  it("writes application.properties", () => {
    expect(formatConnections(items, "properties")).toBe(
      "aws.endpoint=http://localhost:4566\nkafka.bootstrap-servers=localhost:9092",
    );
  });

  it("writes application.yml with quoted values", () => {
    expect(formatConnections(items, "yaml")).toBe(
      'aws:\n  endpoint: "http://localhost:4566"\nkafka:\n  bootstrap-servers: "localhost:9092"',
    );
  });

  it("escapes quotes and backslashes in yaml", () => {
    const value = String.raw`say "hi" C:\temp`;
    expect(formatConnections([{ key: "a.b", label: "x", value }], "yaml")).toBe(
      String.raw`a:
  b: "say \"hi\" C:\\temp"`,
    );
  });
});
