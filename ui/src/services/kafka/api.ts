import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { retry, unwrap } from "../api";

export type TopicSummary = components["schemas"]["TopicSummary"];
export type TopicDetails = components["schemas"]["TopicDetails"];
export type GroupSummary = components["schemas"]["GroupSummary"];
export type GroupDetails = components["schemas"]["GroupDetails"];

/** Query keys for the Kafka pages; a list key is the prefix of its children's, so invalidating it refreshes both. */
export const kafkaKeys = {
  topics: ["kafka", "topics"] as const,
  topic: (name: string) => ["kafka", "topics", name] as const,
  groups: ["kafka", "groups"] as const,
  group: (name: string) => ["kafka", "groups", name] as const,
};

export const useTopics = () =>
  useQuery({
    queryKey: kafkaKeys.topics,
    queryFn: () => unwrap<TopicSummary[]>(api.GET("/api/v1/services/kafka/topics")),
    retry,
  });

/** One topic with its partitions, config and group lag, refreshed every 5 s. */
export const useTopic = (name: string) =>
  useQuery({
    queryKey: kafkaKeys.topic(name),
    queryFn: () =>
      unwrap<TopicDetails>(api.GET("/api/v1/services/kafka/topics/{name}", { params: { path: { name } } })),
    refetchInterval: 5000,
    retry,
  });

export const useGroups = () =>
  useQuery({
    queryKey: kafkaKeys.groups,
    queryFn: () => unwrap<GroupSummary[]>(api.GET("/api/v1/services/kafka/groups")),
    retry,
  });

/** One consumer group with its members and offsets, refreshed every 5 s. */
export const useGroup = (name: string) =>
  useQuery({
    queryKey: kafkaKeys.group(name),
    queryFn: () =>
      unwrap<GroupDetails>(
        api.GET("/api/v1/services/kafka/groups/{group}", { params: { path: { group: name } } }),
      ),
    refetchInterval: 5000,
    retry,
  });

export type StreamOptions = {
  start?: "latest" | "earliest" | "offset" | "timestamp";
  offset?: number;
  timestamp?: number;
  key?: string;
  contains?: string;
};

/** Where a topic's messages stream from (server-sent events); empty options are left out. */
export function topicStreamUrl(topic: string, options: StreamOptions) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(options))
    if (value !== undefined && value !== "") query.set(name, String(value));
  const search = query.size > 0 ? `?${query}` : "";
  return `/api/v1/services/kafka/topics/${encodeURIComponent(topic)}/messages/stream${search}`;
}
