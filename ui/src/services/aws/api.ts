import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";

export type Bucket = components["schemas"]["Bucket"];
export type Queue = components["schemas"]["Queue"];
export type Topic = components["schemas"]["Topic"];
export type Subscription = components["schemas"]["Subscription"];
export type Table = components["schemas"]["Table"];
/** A scan page whose items stay as the exact JSON text the platform sent. */
export type ItemPage = { items: string[]; cursor?: string };
export type ObjectListing = components["schemas"]["ObjectListing"];
export type ObjectDetails = components["schemas"]["ObjectDetails"];

/** Query keys for the AWS pages; a list key is the prefix of its children's, so invalidating it refreshes both. */
export const awsKeys = {
  buckets: ["aws", "s3", "buckets"] as const,
  bucketObjects: (bucket: string) => ["aws", "s3", "buckets", bucket, "objects"] as const,
  objects: (bucket: string, prefix: string) => [...awsKeys.bucketObjects(bucket), prefix] as const,
  object: (bucket: string, key: string) => ["aws", "s3", "buckets", bucket, "object", key] as const,
  queues: ["aws", "sqs", "queues"] as const,
  queue: (name: string) => ["aws", "sqs", "queues", name] as const,
  topics: ["aws", "sns", "topics"] as const,
  subscriptions: (topic: string) => ["aws", "sns", "topics", topic, "subscriptions"] as const,
  tables: ["aws", "dynamodb", "tables"] as const,
  items: (table: string) => ["aws", "dynamodb", "tables", table, "items"] as const,
};

/** Unwraps an openapi-fetch result: the data, or the problem+json body thrown as the error. */
export async function unwrap<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error !== undefined) throw error;
  return data as T;
}

/** The human-readable cause of a failed AWS call: the problem's `detail`, else the error's message. */
export function toProblem(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const { detail, message } = error as { detail?: unknown; message?: unknown };
    if (typeof detail === "string") return detail;
    if (typeof message === "string") return message;
  }
  return String(error);
}

/** The kind of a problem+json error (`conflict`, `not-found`, ...), if the error is one. */
export function problemKind(error: unknown): string | undefined {
  const { type } = (error ?? {}) as { type?: unknown };
  return typeof type === "string" ? type.replace("urn:stackemu:problem:", "") : undefined;
}

/** The platform answers 4xx for what trying again cannot fix (not ready, missing, invalid); anything else gets one more try. */
const retry = (failureCount: number, error: unknown) => {
  const { status } = (error ?? {}) as { status?: unknown };
  return !(typeof status === "number" && status >= 400 && status < 500) && failureCount < 1;
};

/** Where an object's bytes are served; the key travels as a query parameter so any character survives. */
export const objectContentUrl = (bucket: string, key: string, download = false) => {
  const query = new URLSearchParams({ key });
  if (download) query.set("download", "true");
  return `/api/v1/services/aws/s3/buckets/${encodeURIComponent(bucket)}/objects/content?${query}`;
};

/** Stores `file` under `key`. The body is the raw bytes, so this is a plain PUT rather than a JSON call. */
export async function uploadObject(bucket: string, key: string, file: File): Promise<void> {
  const url = new URL(
    `/api/v1/services/aws/s3/buckets/${encodeURIComponent(bucket)}/objects`,
    globalThis.location.origin,
  );
  url.search = new URLSearchParams({ key }).toString();
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!response.ok) throw await response.json().catch(() => new Error(response.statusText));
}

export const useBuckets = () =>
  useQuery({
    queryKey: awsKeys.buckets,
    queryFn: () => unwrap<Bucket[]>(api.GET("/api/v1/services/aws/s3/buckets")),
    retry,
  });

/** One folder level of a bucket, a page of keys at a time. */
export const useObjects = (bucket: string, prefix: string) =>
  useInfiniteQuery({
    queryKey: awsKeys.objects(bucket, prefix),
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/api/v1/services/aws/s3/buckets/{bucket}/objects", {
          params: { path: { bucket }, query: { prefix: prefix || undefined, token: pageParam } },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextToken,
    retry,
  });

export const useObjectDetails = (bucket: string, key: string) =>
  useQuery({
    queryKey: awsKeys.object(bucket, key),
    queryFn: () =>
      unwrap(
        api.GET("/api/v1/services/aws/s3/buckets/{bucket}/objects/metadata", {
          params: { path: { bucket }, query: { key } },
        }),
      ),
    retry,
  });

/** An object's bytes read as text, for the preview. */
export const useObjectText = (bucket: string, key: string, enabled: boolean) =>
  useQuery({
    queryKey: [...awsKeys.object(bucket, key), "text"],
    queryFn: () =>
      unwrap<string>(
        api.GET("/api/v1/services/aws/s3/buckets/{bucket}/objects/content", {
          params: { path: { bucket }, query: { key } },
          parseAs: "text",
        }),
      ),
    enabled,
    retry,
  });

export const useQueues = () =>
  useQuery({
    queryKey: awsKeys.queues,
    queryFn: () => unwrap<Queue[]>(api.GET("/api/v1/services/aws/sqs/queues")),
    retry,
  });

export const useTopics = () =>
  useQuery({
    queryKey: awsKeys.topics,
    queryFn: () => unwrap<Topic[]>(api.GET("/api/v1/services/aws/sns/topics")),
    retry,
  });

export const useTables = () =>
  useQuery({
    queryKey: awsKeys.tables,
    queryFn: () => unwrap<Table[]>(api.GET("/api/v1/services/aws/dynamodb/tables")),
    retry,
  });

/** One queue with its live counts, refreshed every 5 s. */
export const useQueue = (name: string) =>
  useQuery({
    queryKey: awsKeys.queue(name),
    queryFn: () =>
      unwrap<Queue>(api.GET("/api/v1/services/aws/sqs/queues/{name}", { params: { path: { name } } })),
    refetchInterval: 5000,
    retry,
  });

export const useSubscriptions = (topic: string) =>
  useQuery({
    queryKey: awsKeys.subscriptions(topic),
    queryFn: () =>
      unwrap<Subscription[]>(
        api.GET("/api/v1/services/aws/sns/topics/{name}/subscriptions", {
          params: { path: { name: topic } },
        }),
      ),
    retry,
  });

/** The top-level members of the JSON object or array in `text`, each as its own untouched source text. */
export function members(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === '"') {
      i++;
      while (text.charAt(i) !== '"') i += text.charAt(i) === "\\" ? 2 : 1;
    } else if (c === "{" || c === "[") depth++;
    else if (c === "}" || c === "]") {
      if (--depth === 0 && text.slice(start, i).trim()) out.push(text.slice(start, i).trim());
    } else if (c === "," && depth === 1) {
      out.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  return out;
}

/** An object member `"name": value` as its name and the value's source text. */
export function splitMember(member: string): [name: string, value: string] {
  const [, name = "", value = ""] = /^("(?:[^"\\]|\\.)*")\s*:\s*([\s\S]*)$/.exec(member) ?? [];
  return [JSON.parse(name || '""'), value];
}

/** Reads a scan response without parsing the items, so numbers keep every digit. */
export function splitPage(text: string): ItemPage {
  const fields = Object.fromEntries(members(text).map(splitMember));
  return {
    items: members(fields.items ?? "[]"),
    cursor: fields.cursor ? JSON.parse(fields.cursor) : undefined,
  };
}

/** One page of a table's items; "Load more" follows the cursor, and the last page may come back empty. */
export const useItems = (table: string) =>
  useInfiniteQuery({
    queryKey: awsKeys.items(table),
    queryFn: async ({ pageParam }) =>
      splitPage(
        await unwrap<string>(
          api.GET("/api/v1/services/aws/dynamodb/tables/{name}/items", {
            params: { path: { name: table }, query: { cursor: pageParam } },
            parseAs: "text",
          }),
        ),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor,
    retry,
  });

/** The key of an item (or of text being edited) as JSON text, taken member by member so numbers stay exact; undefined if the text is not an object. */
export function itemKey(table: Table, item: string): string | undefined {
  try {
    if (!item.trimStart().startsWith("{")) return undefined;
    const fields = new Map(members(item).map(splitMember));
    const names = [table.partitionKey.name, table.sortKey?.name].filter((name) => name !== undefined);
    return `{${names.map((name) => `${JSON.stringify(name)}:${fields.get(name) ?? "null"}`).join(",")}}`;
  } catch {
    return undefined;
  }
}
