import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";

export type Bucket = components["schemas"]["Bucket"];
export type Queue = components["schemas"]["Queue"];
export type Topic = components["schemas"]["Topic"];
export type Subscription = components["schemas"]["Subscription"];
export type Table = components["schemas"]["Table"];
/** A scan page parsed without losing number digits. */
export type Item = Record<string, unknown>;
export type ItemPage = { items: Item[]; cursor?: string | null };
export type ObjectListing = components["schemas"]["ObjectListing"];
export type ObjectDetails = components["schemas"]["ObjectDetails"];

/** Query keys for the AWS pages; a list key is the prefix of its children's, so invalidating it refreshes both. */
export const awsKeys = {
  buckets: ["aws", "s3", "buckets"] as const,
  bucket: (bucket: string) => ["aws", "s3", "buckets", bucket] as const,
  bucketObjects: (bucket: string) => [...awsKeys.bucket(bucket), "objects"] as const,
  objects: (bucket: string, prefix: string) => [...awsKeys.bucketObjects(bucket), prefix] as const,
  object: (bucket: string, key: string) => [...awsKeys.bucket(bucket), "object", key] as const,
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

/** Parses JSON keeping every digit of its numbers: they come back as raw JSON, which `JSON.stringify` writes out unchanged. */
export const parseLossless = (text: string) =>
  JSON.parse(text, (_key, value, { source }) =>
    typeof value === "number" && source ? JSON.rawJSON(source) : value,
  );

/** The key of an item as JSON text, numbers written as they were parsed; undefined if the value is not an item. */
export function itemKey(table: Table, item: unknown, replacer?: (key: string, value: unknown) => unknown) {
  if (typeof item !== "object" || item === null || Array.isArray(item)) return undefined;
  const fields = item as Record<string, unknown>;
  return JSON.stringify(
    Object.fromEntries(
      [table.partitionKey.name, table.sortKey?.name]
        .filter((name) => name !== undefined)
        .map((name) => [name, fields[name] ?? null]),
    ),
    replacer,
  );
}

/** A decimal's digits and exponent with zeros trimmed, so 1, 1.0 and 10E-1 read the same. */
export function canonicalNumber(text: string): string {
  const [, sign = "", int, fraction = "", exponent = "0"] =
    /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(text) ?? [];
  if (int === undefined) return text;
  const digits = (int + fraction).replace(/^0+/, "");
  const significant = digits.replace(/0+$/, "");
  if (significant === "") return "0";
  return `${sign}${significant}e${Number(exponent) - fraction.length + digits.length - significant.length}`;
}

/** Whether two items have the same key as DynamoDB sees it, where numbers are equal by value. */
export function sameKey(table: Table, a: unknown, b: unknown): boolean {
  const byValue = (_key: string, value: unknown) =>
    typeof value === "number" || (typeof value === "object" && value !== null && "rawJSON" in value)
      ? `#${canonicalNumber(JSON.stringify(value))}`
      : value;
  return itemKey(table, a, byValue) === itemKey(table, b, byValue);
}

/** One page of a table's items; "Load more" follows the cursor, and the last page may come back empty. */
export const useItems = (table: string) =>
  useInfiniteQuery({
    queryKey: awsKeys.items(table),
    queryFn: async ({ pageParam }): Promise<ItemPage> =>
      parseLossless(
        await unwrap<string>(
          api.GET("/api/v1/services/aws/dynamodb/tables/{name}/items", {
            params: { path: { name: table }, query: { cursor: pageParam } },
            parseAs: "text",
          }),
        ),
      ) as ItemPage,
    // structural sharing would rebuild changed rawJSON numbers as plain {rawJSON} objects
    structuralSharing: false,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.cursor ?? undefined,
    retry,
  });
