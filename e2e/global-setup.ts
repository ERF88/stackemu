import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { docker, removeStacks } from "./docker";
import { LABEL, PROJECTS, RELOAD_FIXTURE, stacks } from "./stacks";

const IMAGE = "stackemu:e2e";

async function healthy(url: string, deadline: number) {
  while (Date.now() < deadline) {
    try {
      if ((await fetch(`${url}/q/health/ready`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((done) => setTimeout(done, 500));
  }
  throw new Error(`${url} did not become healthy`);
}

/** Builds the image from app/target/quarkus-app and starts one container per fixture. */
export default async function globalSetup() {
  const fixtures = process.env.E2E_FIXTURES_HOST_DIR ?? resolve("fixtures");
  removeStacks(LABEL, PROJECTS);
  prepareReloadFixture();
  docker("build", "-t", IMAGE, "..");
  for (const { fixture, url } of Object.values(stacks)) {
    const port = new URL(url).port;
    docker(
      "run", "-d", "--label", LABEL,
      "-p", `127.0.0.1:${port}:7070`,
      "-v", "/var/run/docker.sock:/var/run/docker.sock",
      "-v", `${fixtures}/${fixture}:/project:ro`,
      IMAGE,
    );
  }
  const deadline = Date.now() + 60_000;
  await Promise.all(Object.values(stacks).map(({ url }) => healthy(url, deadline)));
}

/** A copy of the aws fixture under its own project name and AWS port, so the reload test never touches a committed file. */
function prepareReloadFixture() {
  const target = resolve(RELOAD_FIXTURE);
  mkdirSync(target, { recursive: true });
  const yaml = readFileSync(resolve("fixtures/aws/stackemu.yaml"), "utf8")
    .replace("project: e2e-aws", "project: e2e-aws-reload")
    .replace("  aws:", "  aws:\n    port: 4567");
  if (!yaml.includes("project: e2e-aws-reload") || !yaml.includes("port: 4567"))
    throw new Error("fixtures/aws/stackemu.yaml no longer has the layout the reload copy edits");
  writeFileSync(`${target}/stackemu.yaml`, yaml);
}
