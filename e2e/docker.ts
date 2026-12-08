import { execFileSync } from "node:child_process";

/** Runs the Docker CLI named by E2E_DOCKER (for example "wsl.exe -e docker"), default "docker". */
export function docker(...args: string[]): string {
  const [command = "docker", ...prefix] = (process.env.E2E_DOCKER ?? "docker").split(" ");
  return execFileSync(command, [...prefix, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
}

export function removeStacks(label: string) {
  const ids = docker("ps", "-aq", "--filter", `label=${label}`).split(/\s+/).filter(Boolean);
  if (ids.length > 0) docker("rm", "-f", ...ids);
}
