import type { ConnectionInfo } from "@/api/types";

export type ConnectionFormat = "env" | "properties" | "yaml";

type Tree = { [key: string]: Tree | string };

const quote = (value: string) => `"${value.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

function yaml(tree: Tree, indent = ""): string[] {
  return Object.entries(tree).flatMap(([key, child]) =>
    typeof child === "string"
      ? [`${indent}${key}: ${quote(child)}`]
      : [`${indent}${key}:`, ...yaml(child, `${indent}  `)],
  );
}

function toTree(items: ConnectionInfo[]): Tree {
  const root: Tree = {};
  for (const { key, value } of items) {
    const parts = key.split(".");
    const leaf = parts.pop() ?? key;
    let node = root;
    for (const part of parts) {
      const next = node[part];
      if (typeof next !== "object") node[part] = {};
      node = node[part] as Tree;
    }
    node[leaf] = value;
  }
  return root;
}

/** Connection details in the shape an application reads them: .env, application.properties or application.yml. */
export function formatConnections(items: ConnectionInfo[], format: ConnectionFormat): string {
  switch (format) {
    case "env":
      return items
        .map(({ key, value }) => `${key.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}=${value}`)
        .join("\n");
    case "properties":
      return items.map(({ key, value }) => `${key}=${value}`).join("\n");
    case "yaml":
      return yaml(toTree(items)).join("\n");
  }
}
