import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toProblem } from "../../api";
import { read, refusal } from "../../eventStream";
import type { JournalBatch, RequestSummary } from "../api";

export const MAX_ROWS = 1000;
export const JOURNAL_STREAM_URL = "/api/v1/services/wiremock/requests/stream";

type Stream = {
  /** The connection these rows came from, so rows of a closed one never show for the next. */
  generation: string;
  rows: RequestSummary[];
  received: number;
  state: "connecting" | "live" | "stopped";
  error?: string;
};
const opening = (generation: string): Stream => ({ generation, rows: [], received: 0, state: "connecting" });

/**
 * The request journal over server-sent events: the newest 1,000 requests, newest first, and how many arrived.
 * A `failed` event or a transport error ends it for good (a reconnect would replay from the start); `reset` reopens,
 * with no rows, which is also what follows clearing the journal. Pausing is the table's: this keeps collecting.
 * EventSource hides why a stream did not open (409 not ready), so that cause is fetched once.
 */
export function useJournalStream() {
  const { t } = useTranslation();
  const [stream, setStream] = useState<Stream>(() => opening(""));
  const [attempt, setAttempt] = useState(0);
  const generation = `${JOURNAL_STREAM_URL}#${attempt}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `generation` stands for the attempt; `t` is stable
  useEffect(() => {
    setStream(opening(generation));
    const source = new EventSource(JOURNAL_STREAM_URL);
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
    source.addEventListener("requests", (event) => {
      opened = true;
      const batch = read<JournalBatch>(event);
      if (!batch) return stop(t("wiremock.journal.unreadable"));
      setStream((now) => ({
        ...now,
        state: "live",
        // a batch is oldest first, the rows newest first
        rows: [...batch.requests.toReversed(), ...now.rows].slice(0, MAX_ROWS),
        received: now.received + batch.requests.length,
      }));
    });
    source.addEventListener("failed", (event) => {
      const problem = read<object>(event);
      stop(problem ? toProblem(problem) : t("wiremock.journal.connectionLost"));
    });
    source.onerror = () => {
      if (opened) return stop(t("wiremock.journal.connectionLost"));
      source.close();
      refusal(JOURNAL_STREAM_URL, ended.signal).then((cause) => {
        if (!ended.signal.aborted) stop(cause ?? t("wiremock.journal.connectionLost"));
      });
    };
    return () => {
      ended.abort();
      source.close();
    };
  }, [generation]);

  // until the effect has reopened the stream, the previous connection's rows must not show
  const current = stream.generation === generation ? stream : opening(generation);
  return { ...current, generation, reset: () => setAttempt((n) => n + 1) };
}
