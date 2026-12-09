import { execFileSync } from "node:child_process";

/** Runs the Docker CLI named by E2E_DOCKER (for example "wsl.exe -e docker"), default "docker". */
export function docker(...args: string[]): string {
  const [command = "docker", ...prefix] = (process.env.E2E_DOCKER ?? "docker").split(" ");
  return execFileSync(command, [...prefix, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

const ids = (...args: string[]) => docker(...args).split(/\s+/).filter(Boolean);

/**
 * Removes the e2e StackEmu containers and everything they started for the given projects:
 * containers (by StackEmu's project label), the `stackemu-<project>` network and its `stackemu-<project>-*` volumes.
 */
export function removeStacks(label: string, projects: string[]) {
  const all = [
    ...ids("ps", "-aq", "--filter", `label=${label}`),
    ...projects.flatMap((project) => ids("ps", "-aq", "--filter", `label=dev.stackemu.project=${project}`)),
  ];
  if (all.length > 0) docker("rm", "-f", ...all);
  for (const project of projects) {
    const network = ids("network", "ls", "-q", "--filter", `name=^stackemu-${project}$`);
    if (network.length > 0) docker("network", "rm", ...network);
    // one volume per service; the anchored id keeps e2e-aws from matching e2e-aws-reload or a developer's e2e-aws-*
    const volumes = ids("volume", "ls", "-q", "--filter", `name=^stackemu-${project}-[a-z0-9]+$`);
    if (volumes.length > 0) docker("volume", "rm", ...volumes);
  }
}
