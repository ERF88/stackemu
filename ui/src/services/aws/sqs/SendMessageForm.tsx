import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { unwrap } from "../../api";
import { awsKeys, type Queue } from "../api";
import { type AttributeRow, FifoIdFields, MessageAttributeRows, toAttributes } from "../MessageFields";

/** The message to send: payload, typed attributes and, for FIFO queues, the group and deduplication ids. */
export function SendMessageForm({ queue }: { queue: Queue }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [rows, setRows] = useState<AttributeRow[]>([]);
  const [groupId, setGroupId] = useState("");
  const [deduplicationId, setDeduplicationId] = useState("");
  const send = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/aws/sqs/queues/{name}/messages", {
          params: { path: { name: queue.name } },
          body: {
            body,
            attributes: toAttributes(rows),
            groupId: groupId.trim() || undefined,
            deduplicationId: deduplicationId || undefined,
          },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: awsKeys.queue(queue.name) }),
  });
  const missingGroup = queue.fifo && !groupId.trim();

  return (
    <form
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate();
      }}
    >
      <PayloadEditor
        value={body}
        onChange={setBody}
        language={/^\s*[[{]/.test(body) ? "json" : "text"}
        label={t("aws.sqs.body")}
      />
      <MessageAttributeRows rows={rows} onChange={setRows} />
      {queue.fifo && (
        <FifoIdFields
          groupId={groupId}
          deduplicationId={deduplicationId}
          onGroupId={setGroupId}
          onDeduplicationId={setDeduplicationId}
        />
      )}
      {missingGroup && <p className="text-text-muted text-sm">{t("aws.sqs.groupRequired")}</p>}
      <MutationError mutation={send} />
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
