import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { retry, unwrap } from "../api";

export type QueueSummary = components["schemas"]["QueueSummary"];
export type QueueDetails = components["schemas"]["QueueDetails"];
export type ExchangeSummary = components["schemas"]["ExchangeSummary"];
export type ExchangeDetails = components["schemas"]["ExchangeDetails"];
export type BindingInfo = components["schemas"]["BindingInfo"];
export type PeekedMessage = components["schemas"]["PeekedMessage"];

/** The default exchange has no name in RabbitMQ; StackEmu's API and routes call it this. */
export const DEFAULT_EXCHANGE = "amq.default";

/** Query keys for the RabbitMQ pages; a list key is the prefix of its children's, so invalidating it refreshes both. */
export const rabbitKeys = {
  queues: ["rabbitmq", "queues"] as const,
  queue: (name: string) => ["rabbitmq", "queues", name] as const,
  exchanges: ["rabbitmq", "exchanges"] as const,
  exchange: (name: string) => ["rabbitmq", "exchanges", name] as const,
};

/** Whether two bindings are the same one: RabbitMQ tells bindings apart by these three. */
export const sameBinding = (a: BindingInfo, b: BindingInfo) =>
  a.exchange === b.exchange && a.queue === b.queue && a.propertiesKey === b.propertiesKey;

/** Router paths with the name as one segment: a queue name may hold "/", "?", "#" or "%". */
export const queuePath = (name: string) => `/services/rabbitmq/queues/${encodeURIComponent(name)}`;
export const exchangePath = (name: string) => `/services/rabbitmq/exchanges/${encodeURIComponent(name)}`;

/** Every queue with its counts, refreshed every 5 s (RabbitMQ itself updates statistics at that pace). */
export const useQueues = () =>
  useQuery({
    queryKey: rabbitKeys.queues,
    queryFn: () => unwrap<QueueSummary[]>(api.GET("/api/v1/services/rabbitmq/queues")),
    refetchInterval: 5000,
    retry,
  });

/** One queue with its arguments and bindings, refreshed every 5 s. */
export const useQueue = (name: string) =>
  useQuery({
    queryKey: rabbitKeys.queue(name),
    queryFn: () =>
      unwrap<QueueDetails>(
        api.GET("/api/v1/services/rabbitmq/queues/{name}", { params: { path: { name } } }),
      ),
    refetchInterval: 5000,
    retry,
  });

export const useExchanges = () =>
  useQuery({
    queryKey: rabbitKeys.exchanges,
    queryFn: () => unwrap<ExchangeSummary[]>(api.GET("/api/v1/services/rabbitmq/exchanges")),
    refetchInterval: 5000,
    retry,
  });

export const useExchange = (name: string) =>
  useQuery({
    queryKey: rabbitKeys.exchange(name),
    queryFn: () =>
      unwrap<ExchangeDetails>(
        api.GET("/api/v1/services/rabbitmq/exchanges/{name}", { params: { path: { name } } }),
      ),
    retry,
  });
