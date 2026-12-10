import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LiveTable } from "@/components/live/LiveTable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { StreamOptions } from "../api";
import { ContentText, MessageDetail } from "./MessageDetail";
import { type KafkaMessage, useTopicStream } from "./useTopicStream";

const VALUE_LIMIT = 200;
type Start = NonNullable<StreamOptions["start"]>;
const STARTS: { id: Start; label: string }[] = [
  { id: "latest", label: "kafka.messages.startLatest" },
  { id: "earliest", label: "kafka.messages.startEarliest" },
  { id: "offset", label: "kafka.messages.startOffset" },
  { id: "timestamp", label: "kafka.messages.startTime" },
];

type Draft = { start: Start; offset: string; time: string; key: string; contains: string };
const BLANK: Draft = { start: "latest", offset: "", time: "", key: "", contains: "" };

/** The stream options a draft stands for, or undefined while its offset or time is not a valid value. */
function toOptions(draft: Draft): StreamOptions | undefined {
  const filters = { key: draft.key.trim(), contains: draft.contains.trim() };
  if (draft.start === "offset") {
    const offset = Number(draft.offset);
    return draft.offset !== "" && Number.isInteger(offset) && offset >= 0
      ? { start: "offset", offset, ...filters }
      : undefined;
  }
  if (draft.start === "timestamp") {
    const timestamp = Date.parse(draft.time);
    return Number.isNaN(timestamp) ? undefined : { start: "timestamp", timestamp, ...filters };
  }
  return { start: draft.start, ...filters };
}

const oneLine = (text: string) => {
  const line = text.replace(/\s+/g, " ");
  return line.length > VALUE_LIMIT ? `${line.slice(0, VALUE_LIMIT)}…` : line;
};

/** A topic's messages live: where to start, what to filter, and the rows as they arrive. */
export function MessagesTab({ topic }: { topic: string }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState(BLANK);
  const [options, setOptions] = useState<StreamOptions>({ start: "latest" });
  const [paused, setPaused] = useState(false);
  const [committed, setCommitted] = useState(false);
  const stream = useTopicStream(topic, options);
  // a new or restarted stream starts live, never held on the previous one
  const [seen, setSeen] = useState(stream.generation);
  if (seen !== stream.generation) {
    setSeen(stream.generation);
    setPaused(false);
  }

  // an offset or time start without a valid value keeps the current stream, and says so once the
  // user commits it (blur or Enter), not as soon as the mode is chosen
  const invalid = committed && toOptions(draft) === undefined;
  const commit = (next: Draft, flag = true) => {
    const applied = toOptions(next);
    if (applied) setOptions(applied);
    setCommitted(flag && applied === undefined);
  };
  const edit = (change: Partial<Draft>, apply = false) => {
    const next = { ...draft, ...change };
    setDraft(next);
    if (apply) commit(next, false);
  };
  const applyOnEnter = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") commit(draft);
  };

  const formatTime = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "medium" }),
    [i18n.language],
  );
  const columns = [
    {
      id: "partition",
      header: t("kafka.topic.partition"),
      cell: (m: KafkaMessage) => m.partition,
      width: "5rem",
    },
    { id: "offset", header: t("kafka.messages.offset"), cell: (m: KafkaMessage) => m.offset, width: "6rem" },
    {
      id: "time",
      header: t("kafka.messages.time"),
      cell: (m: KafkaMessage) => formatTime.format(new Date(m.timestamp)),
      width: "11rem",
    },
    {
      id: "key",
      header: t("kafka.topic.key"),
      cell: (m: KafkaMessage) => <ContentText content={m.key} empty="null" />,
      width: "10rem",
    },
    {
      id: "value",
      header: t("kafka.topic.value"),
      cell: (m: KafkaMessage) =>
        m.value ? (
          <ContentText content={{ ...m.value, text: oneLine(m.value.text) }} empty="tombstone" />
        ) : (
          <ContentText content={null} empty="tombstone" />
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-start`}>{t("kafka.messages.start")}</Label>
          <select
            id={`${id}-start`}
            className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
            value={draft.start}
            onChange={(event) => edit({ start: event.target.value as Start }, true)}
          >
            {STARTS.map((start) => (
              <option key={start.id} value={start.id}>
                {t(start.label)}
              </option>
            ))}
          </select>
        </div>
        {draft.start === "offset" && (
          <div className="flex w-28 flex-col gap-1.5">
            <Label htmlFor={`${id}-offset`}>{t("kafka.messages.offsetInput")}</Label>
            <Input
              id={`${id}-offset`}
              type="number"
              min={0}
              value={draft.offset}
              onChange={(event) => edit({ offset: event.target.value })}
              onBlur={() => commit(draft)}
              onKeyDown={applyOnEnter}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-start-hint` : undefined}
            />
          </div>
        )}
        {draft.start === "timestamp" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-time`}>{t("kafka.messages.timeInput")}</Label>
            <Input
              id={`${id}-time`}
              type="datetime-local"
              value={draft.time}
              onChange={(event) => edit({ time: event.target.value })}
              onBlur={() => commit(draft)}
              onKeyDown={applyOnEnter}
              aria-invalid={invalid}
              aria-describedby={invalid ? `${id}-start-hint` : undefined}
            />
          </div>
        )}
        <div className="flex w-40 flex-col gap-1.5">
          <Label htmlFor={`${id}-key`}>{t("kafka.topic.key")}</Label>
          <Input
            id={`${id}-key`}
            autoComplete="off"
            value={draft.key}
            onChange={(event) => edit({ key: event.target.value })}
            onBlur={() => commit(draft)}
            onKeyDown={applyOnEnter}
          />
        </div>
        <div className="flex w-56 flex-col gap-1.5">
          <Label htmlFor={`${id}-contains`}>{t("kafka.messages.content")}</Label>
          <Input
            id={`${id}-contains`}
            autoComplete="off"
            value={draft.contains}
            onChange={(event) => edit({ contains: event.target.value })}
            onBlur={() => commit(draft)}
            onKeyDown={applyOnEnter}
          />
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span role="status" className="text-sm text-text-muted">
            {t(`kafka.messages.${stream.state}`)}
          </span>
          <Button variant="outline" onClick={() => setPaused(!paused)}>
            {paused ? t("kafka.messages.resume") : t("kafka.messages.pause")}
          </Button>
        </div>
      </div>
      {invalid && (
        <p id={`${id}-start-hint`} className="text-danger text-xs">
          {t(draft.start === "offset" ? "kafka.messages.offsetNeeded" : "kafka.messages.timeNeeded")}
        </p>
      )}
      {stream.state === "stopped" && (
        <div role="alert" className="flex items-center gap-3 rounded-md border border-danger p-3 text-sm">
          <span>{stream.error}</span>
          <Button variant="outline" size="sm" onClick={stream.restart}>
            {t("kafka.messages.reconnect")}
          </Button>
        </div>
      )}
      {stream.omitted > 0 && (
        <p role="status" className="rounded-md bg-warning-bg p-3 text-sm text-warning">
          {t("kafka.messages.skipped", { count: stream.omitted })}
        </p>
      )}
      <div className="flex h-[32rem] flex-col">
        <LiveTable
          // a new or restarted stream gets a new table, so one frozen on the old stream must not outlive it
          key={stream.generation}
          rows={stream.rows}
          received={stream.received}
          rowKey={(m) => `${m.partition}:${m.offset}`}
          columns={columns}
          paused={paused}
          onPausedChange={setPaused}
          label={t("kafka.topic.tabMessages")}
          renderDetail={(m) => <MessageDetail message={m} />}
          empty={<p className="p-6 text-center text-sm text-text-muted">{t("kafka.messages.empty")}</p>}
        />
      </div>
    </div>
  );
}
