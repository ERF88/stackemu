import { useMutation } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadViewer } from "@/components/payload/PayloadViewer";
import { formatPayload } from "@/components/payload/payload-format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBytes } from "@/lib/format";
import { unwrap } from "../../api";
import { DEFAULT_EXCHANGE, type PeekedMessage } from "../api";

const PAYLOAD_LIMIT = 200;
const MAX_COUNT = 100;

const oneLine = (text: string) => {
  const line = text.replace(/\s+/g, " ");
  return line.length > PAYLOAD_LIMIT ? `${line.slice(0, PAYLOAD_LIMIT)}…` : line;
};
const show = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));

/** Key/value pairs as a definition list, or `empty` when there are none. */
function Pairs({ title, pairs, empty }: { title: string; pairs: Record<string, unknown>; empty: string }) {
  const entries = Object.entries(pairs);
  return (
    <>
      <h4 className="font-medium">{title}</h4>
      {entries.length === 0 ? (
        <p className="text-text-muted">{empty}</p>
      ) : (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 font-mono text-xs">
          {entries.map(([key, value]) => (
            <div key={key} className="contents">
              <dt className="text-text-muted">{key}</dt>
              <dd className="break-all">{show(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function Message({ message }: { message: PeekedMessage }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { payload } = message;
  const json = !payload.base64 && formatPayload(payload.text, "json").ok;
  return (
    <li className="rounded-md border border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-3 text-left text-sm"
      >
        <ChevronRight aria-hidden className={open ? "size-4 rotate-90" : "size-4"} />
        <span className="text-text-muted">
          {message.exchange === DEFAULT_EXCHANGE ? t("rabbitmq.defaultExchange") : message.exchange}
        </span>
        <span className="font-mono">{message.routingKey}</span>
        {message.redelivered && <Badge>{t("rabbitmq.messages.redelivered")}</Badge>}
        {payload.base64 && <Badge>{t("rabbitmq.messages.binary")}</Badge>}
        {message.truncated && (
          <Badge>{t("rabbitmq.messages.truncated", { size: formatBytes(message.payloadBytes) })}</Badge>
        )}
        <span className="min-w-0 flex-1 truncate font-mono text-xs">{oneLine(payload.text)}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-border border-t p-3 text-sm">
          <PayloadViewer value={payload.text} language={json ? "json" : "text"} />
          <Pairs
            title={t("rabbitmq.messages.headers")}
            pairs={message.headers}
            empty={t("rabbitmq.messages.noHeaders")}
          />
          <Pairs
            title={t("rabbitmq.messages.properties")}
            pairs={message.properties}
            empty={t("rabbitmq.messages.noProperties")}
          />
        </div>
      )}
    </li>
  );
}

/** Reads a queue's messages without consuming them: nothing is fetched until the button is pressed. */
export function MessagesTab({ queue }: { queue: string }) {
  const { t } = useTranslation();
  const id = useId();
  const [count, setCount] = useState("10");
  const read = useMutation({
    mutationFn: () =>
      unwrap<PeekedMessage[]>(
        api.POST("/api/v1/services/rabbitmq/queues/{name}/messages/peek", {
          params: { path: { name: queue } },
          body: { count: Number(count) },
        }),
      ),
  });
  const valid = Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= MAX_COUNT;

  return (
    <div className="flex flex-col gap-3">
      <p role="note" className="rounded-md bg-warning-bg p-3 text-sm text-warning">
        {t("rabbitmq.messages.warning")}
      </p>
      <div className="flex items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-count`}>{t("rabbitmq.messages.count")}</Label>
          <Input
            id={`${id}-count`}
            type="number"
            className="w-28"
            min={1}
            max={MAX_COUNT}
            value={count}
            onChange={(event) => setCount(event.target.value)}
            aria-invalid={!valid}
          />
        </div>
        <Button variant="outline" disabled={!valid || read.isPending} onClick={() => read.mutate()}>
          {t("rabbitmq.messages.get")}
        </Button>
      </div>
      <MutationError mutation={read} />
      {read.data &&
        (read.data.length === 0 ? (
          <p className="text-sm text-text-muted">{t("rabbitmq.messages.empty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {read.data.map((message, index) => (
              // peeked messages have no id, and the list is replaced as a whole
              // biome-ignore lint/suspicious/noArrayIndexKey: position is the only identity
              <Message key={index} message={message} />
            ))}
          </ul>
        ))}
    </div>
  );
}
