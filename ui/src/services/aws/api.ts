import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";

export type Bucket = components["schemas"]["Bucket"];
export type Queue = components["schemas"]["Queue"];
export type Topic = components["schemas"]["Topic"];
export type Table = components["schemas"]["Table"];

/** Query keys for the AWS pages; a list key is the prefix of its children's, so invalidating it refreshes both. */
export const awsKeys = {
  buckets: ["aws", "s3", "buckets"] as const,
  objects: (bucket: string, prefix: string) => ["aws", "s3", "buckets", bucket, "objects", prefix] as const,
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

export const useBuckets = () =>
  useQuery({
    queryKey: awsKeys.buckets,
    queryFn: () => unwrap<Bucket[]>(api.GET("/api/v1/services/aws/s3/buckets")),
  });

export const useQueues = () =>
  useQuery({
    queryKey: awsKeys.queues,
    queryFn: () => unwrap<Queue[]>(api.GET("/api/v1/services/aws/sqs/queues")),
  });

export const useTopics = () =>
  useQuery({
    queryKey: awsKeys.topics,
    queryFn: () => unwrap<Topic[]>(api.GET("/api/v1/services/aws/sns/topics")),
  });

export const useTables = () =>
  useQuery({
    queryKey: awsKeys.tables,
    queryFn: () => unwrap<Table[]>(api.GET("/api/v1/services/aws/dynamodb/tables")),
  });
