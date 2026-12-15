import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { kafkaKeys, type TopicDetails } from "../api";

type HeaderRow = { key: string; value: string };

/** Writes one record to the topic: key, value, headers and, if wanted, the partition. The form stays after a send. */
export function ProduceDialog({
  topic,
  open,
  onOpenChange,
}: {
  topic: TopicDetails;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const id = useId();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [tombstone, setTombstone] = useState(false);
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [partition, setPartition] = useState("");
  const produce = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/kafka/topics/{name}/messages", {
          params: { path: { name: topic.name } },
          body: {
            key: key || undefined,
            // only an explicit tombstone sends no value: on a compacted topic it deletes the key
            value: tombstone ? undefined : value,
            headers: headers.filter((header) => header.key.trim()),
            partition: partition === "" ? undefined : Number(partition),
          },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kafkaKeys.topic(topic.name) }),
  });

  const last = topic.partitions.length - 1;
  const badPartition =
    partition !== "" &&
    !(Number.isInteger(Number(partition)) && Number(partition) >= 0 && Number(partition) <= last);
  // an edit makes the last answer stale, so it goes
  const edited =
    <A,>(set: (value: A) => void) =>
    (value: A) => {
      if (!produce.isPending) produce.reset();
      set(value);
    };
  const updateHeaders = edited(setHeaders);
  const updateHeader = (index: number, change: Partial<HeaderRow>) =>
    updateHeaders(headers.map((header, i) => (i === index ? { ...header, ...change } : header)));

  // closing drops the draft and any answer so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setKey("");
      setValue("");
      setTombstone(false);
      setHeaders([]);
      setPartition("");
      produce.reset();
    }
    onOpenChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    produce.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined} className="max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("kafka.topic.produceTitle", { name: topic.name })}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-key`}>{t("kafka.topic.key")}</Label>
            <Input
              id={`${id}-key`}
              autoComplete="off"
              value={key}
              onChange={(e) => edited(setKey)(e.target.value)}
            />
          </div>
          <PayloadEditor
            value={value}
            onChange={edited(setValue)}
            language={/^\s*[[{]/.test(value) ? "json" : "text"}
            label={t("kafka.topic.value")}
            disabled={tombstone}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={tombstone}
              onChange={(e) => edited(setTombstone)(e.target.checked)}
            />
            {t("kafka.topic.tombstone")}
          </label>
          {headers.map((header, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place and removed by index
            <div key={index} className="flex items-center gap-2">
              <Input
                aria-label={t("kafka.topic.headerKeyAt", { n: index + 1 })}
                placeholder={t("kafka.topic.headerKey")}
                value={header.key}
                onChange={(e) => updateHeader(index, { key: e.target.value })}
              />
              <Input
                aria-label={t("kafka.topic.headerValueAt", { n: index + 1 })}
                placeholder={t("kafka.topic.headerValue")}
                value={header.value}
                onChange={(e) => updateHeader(index, { value: e.target.value })}
              />
              <Button
                variant="outline"
                size="sm"
                aria-label={t("kafka.topic.removeHeader", { n: index + 1 })}
                onClick={() => updateHeaders(headers.filter((_, i) => i !== index))}
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            variant="outline"
            className="self-start"
            onClick={() => updateHeaders([...headers, { key: "", value: "" }])}
          >
            <Plus aria-hidden />
            {t("kafka.topic.addHeader")}
          </Button>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-partition`}>{t("kafka.topic.producePartition")}</Label>
            <Input
              id={`${id}-partition`}
              type="number"
              min={0}
              max={last}
              className="w-28"
              value={partition}
              onChange={(e) => edited(setPartition)(e.target.value)}
              aria-invalid={badPartition}
            />
            <p className={badPartition ? "text-danger text-xs" : "text-text-muted text-xs"}>
              {t("kafka.topic.partitionRange", { max: last })}
            </p>
          </div>
          <MutationError mutation={produce} />
          {produce.isSuccess && (
            <p role="status" className="text-success text-sm">
              {t("kafka.topic.produced", {
                partition: produce.data.partition,
                offset: produce.data.offset,
              })}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={badPartition || produce.isPending}>
              {t("kafka.topic.send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
