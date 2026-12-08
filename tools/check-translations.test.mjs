import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const tool = join(dirname(fileURLToPath(import.meta.url)), "check-translations.mjs");

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), "stackemu-docs-"));
  for (const file of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), "# doc\n");
  }
  return root;
}

const run = (root) => spawnSync(process.execPath, [tool, root], { encoding: "utf8" });

test("a missing translation fails and is named", () => {
  const result = run(tree(["README.md", "README.pt-BR.md", "docs/en/x.md"]));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/pt-BR\/x\.md/);
});

test("a missing root translation fails and is named", () => {
  const result = run(tree(["README.md", "SECURITY.md"]));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /README\.pt-BR\.md/);
  assert.match(result.stderr, /SECURITY\.pt-BR\.md/);
});

test("a complete tree passes", () => {
  const result = run(tree(["README.md", "README.pt-BR.md", "docs/en/x.md", "docs/pt-BR/x.md"]));
  assert.equal(result.status, 0, result.stderr);
});
