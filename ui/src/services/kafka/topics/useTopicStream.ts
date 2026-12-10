import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { components } from "@/api/schema";
import { type StreamOptions, topicStreamUrl } from "../api";

type Content = components["schemas"]["Content"];
/** At runtime the key, the value (a tombstone) and a header's value can be null, which the generated types leave out. */
export type KafkaMessage = Omit<components["schemas"]["KafkaMessage"], "key" | "value" | "headers"> & {
  key: Content | null;
  value: Content | null;
  headers: { key: string; value: Content | null }[];
};
type MessageBatch = { messages: KafkaMessage[]; omitted: number };

export const MAX_ROWS = 1000;
const PROBE_TIMEOUT_MS = 5000;

type Stream = {
  /** The connection these rows came from, so rows of a closed one never show for the next. */
  generation: string;
  rows: KafkaMessage[];
  received: number;
  omitted: number;
  state: "connecting" | "live" | "stopped";
  error?: string;
};
const opening = (generation: string): Stream => ({
  generation,
  rows: [],
  received: 0,
  omitted: 0,
  state: "connecting",
});

/** An event's JSON data, or undefined when it is not JSON. */
function read<T>(event: Event): T | undefined {
  try {
    return JSON.parse((event as MessageEvent<string>).data);
  } catch {
    return undefined;
  }
}

/** Why the stream URL refused to open, from the problem it answers; undefined when it does not say in time. */
async function refusal(url: string, signal: AbortSignal) {
  try {
    const response = await fetch(new URL(url, globalThis.location.href), {
      signal: AbortSignal.any([signal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]),
    });
    if (response.ok) {
      await response.body?.cancel(); // it opens now: drop this second stream
      return undefined;
    }
    const problem: { detail?: string; title?: string } = await response.json();
    return problem.detail ?? problem.title;
  } catch {
    return undefined;
  }
}

/**
 * A topic's messages over server-sent events: the newest 1,000 rows, how many arrived and how many the server skipped.
 * A `failed` event or a transport error ends it for good (a reconnect would replay from the start); `restart` reopens.
 * EventSource hides why a stream did not open (409 not ready, 404 no topic), so that cause is fetched once.
 */
export function useTopicStream(topic: string, options: StreamOptions) {
  const { t } = useTranslation();
  const [stream, setStream] = useState<Stream>(() => opening(""));
  const [attempt, setAttempt] = useState(0);
  const url = topicStreamUrl(topic, options);
  const generation = `${url}#${attempt}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `generation` stands for the url and the attempt; `t` is stable
  useEffect(() => {
    setStream(opening(generation));
    const source = new EventSource(url);
    const ended = new AbortController();
    let opened = false;
    const stop = (error: string) => {
      source.close();
      setStream((now) => ({ ...now, state: "stopped", error }));
    };
    source.onopen = () => {
      opened = true;
      setStream((now) => (now.state === "connecting" ? { ...now, state: "live" } : now));
    };
    source.addEventListener("messages", (event) => {
      opened = true;
      const batch = read<MessageBatch>(event);
      if (!batch) return stop(t("kafka.messages.unreadable"));
      setStream((now) => ({
        ...now,
        state: "live",
        rows: [...now.rows, ...batch.messages].slice(-MAX_ROWS),
        received: now.received + batch.messages.length,
        omitted: now.omitted + batch.omitted,
      }));
    });
    source.addEventListener("failed", (event) => {
      // also how a stream ends when Kafka goes away mid-way: a service-not-ready problem
      const problem = read<{ detail?: string; title?: string }>(event);
      stop(problem?.detail ?? problem?.title ?? t("kafka.messages.connectionLost"));
    });
    source.onerror = () => {
      if (opened) return stop(t("kafka.messages.connectionLost"));
      source.close();
      refusal(url, ended.signal).then((cause) => {
        if (!ended.signal.aborted) stop(cause ?? t("kafka.messages.connectionLost"));
      });
    };
    return () => {
      ended.abort();
      source.close();
    };
  }, [generation]);

  // until the effect has reopened the stream, the previous connection's rows must not show
  const current = stream.generation === generation ? stream : opening(generation);
  return { ...current, generation, restart: () => setAttempt((n) => n + 1) };
}
