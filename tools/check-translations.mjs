#!/usr/bin/env node
// Every English user document needs a pt-BR twin. Usage: node tools/check-translations.mjs [repo root]
// Exits 1 listing missing translations; warns (exit 0) when an English file changed after its twin.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.argv[2] ?? process.cwd();
const ROOT_DOCS = ["README", "SECURITY", "CONTRIBUTING"];

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
      )
    : [];

const pairs = [
  ...ROOT_DOCS.map((name) => [`${name}.md`, `${name}.pt-BR.md`]).filter(([en]) => existsSync(join(root, en))),
  ...walk(join(root, "docs", "en"))
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const path = relative(join(root, "docs", "en"), file).replaceAll("\\", "/");
      return [`docs/en/${path}`, `docs/pt-BR/${path}`];
    }),
];

const lastChange = (file) => {
  try {
    return Number(execFileSync("git", ["log", "-1", "--format=%ct", "--", file], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()) || 0;
  } catch {
    return 0;
  }
};

const missing = pairs.filter(([, twin]) => !existsSync(join(root, twin)));
for (const [en, twin] of pairs.filter(([, twin]) => existsSync(join(root, twin))))
  if (lastChange(en) > lastChange(twin)) console.warn(`warning: ${en} changed after ${twin}; update the translation`);

if (missing.length > 0) {
  for (const [en, twin] of missing) console.error(`missing translation: ${twin} (for ${en})`);
  process.exit(1);
}
console.log(`translations: ${pairs.length} documents have their pt-BR twin`);
