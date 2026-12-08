import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { awsKeys, type Queue, toProblem, unwrap } from "../api";

const TYPES = ["String", "Number", "Binary"];
type Row = { name: string; type: string; value: string };

/** The message to send: payload, typed attributes and, for FIFO queues, the group and deduplication ids. */
export function SendMessageForm({ queue }: { queue: Queue }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [groupId, setGroupId] = useState("");
  const [deduplicationId, setDeduplicationId] = useState("");
  const send = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/aws/sqs/queues/{name}/messages", {
          params: { path: { name: queue.name } },
          body: {
            body,
            attributes: Object.fromEntries(
              rows.filter((row) => row.name).map(({ name, ...attribute }) => [name, attribute]),
            ),
            groupId: groupId || undefined,
            deduplicationId: deduplicationId || undefined,
          },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: awsKeys.queue(queue.name) }),
  });

  const update = (index: number, change: Partial<Row>) =>
    setRows(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const missingGroup = queue.fifo && !groupId.trim();

  return (
    <form
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate();
      }}
    >
      <PayloadEditor value={body} onChange={setBody} language="text" label={t("aws.sqs.body")} />
      {rows.map((row, index) => (
        // rows have no identity beyond their position
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place and removed by index
        <div key={index} className="flex items-center gap-2">
          <Input
            aria-label={t("aws.sqs.attributeName")}
            placeholder={t("aws.sqs.attributeName")}
            value={row.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <select
            aria-label={t("aws.sqs.attributeType")}
            className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
            value={row.type}
            onChange={(event) => update(index, { type: event.target.value })}
          >
            {TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <Input
            aria-label={t("aws.sqs.attributeValue")}
            placeholder={t("aws.sqs.attributeValue")}
            value={row.value}
            onChange={(event) => update(index, { value: event.target.value })}
          />
          <Button
            variant="outline"
            size="sm"
            aria-label={t("aws.sqs.removeAttribute")}
            onClick={() => setRows(rows.filter((_, i) => i !== index))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => setRows([...rows, { name: "", type: "String", value: "" }])}
      >
        <Plus aria-hidden />
        {t("aws.sqs.addAttribute")}
      </Button>
      {queue.fifo && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="group-id">{t("aws.sqs.groupId")}</Label>
            <Input
              id="group-id"
              autoComplete="off"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dedup-id">{t("aws.sqs.deduplicationId")}</Label>
            <Input
              id="dedup-id"
              autoComplete="off"
              value={deduplicationId}
              onChange={(event) => setDeduplicationId(event.target.value)}
            />
          </div>
        </div>
      )}
      {missingGroup && <p className="text-text-muted text-sm">{t("aws.sqs.groupRequired")}</p>}
      {send.isError && (
        <p role="alert" className="text-danger text-sm">
          {toProblem(send.error)}
        </p>
      )}
      {send.isSuccess && (
        <p role="status" className="text-success text-sm">
          {t("aws.sqs.sent", { id: send.data.messageId })}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={missingGroup || send.isPending}>
        {t("aws.sqs.send")}
      </Button>
    </form>
  );
}
