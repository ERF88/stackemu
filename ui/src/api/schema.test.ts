import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("schema.d.ts matches openapi/openapi.json; run npm run gen:api", () => {
  const out = join(mkdtempSync(join(tmpdir(), "stackemu-")), "schema.d.ts");
  const cli = join("node_modules", "openapi-typescript", "bin", "cli.js");
  execFileSync(process.execPath, [cli, "../openapi/openapi.json", "-o", out], { stdio: "pipe" });
  expect(readFileSync("src/api/schema.d.ts", "utf8")).toBe(readFileSync(out, "utf8"));
});
