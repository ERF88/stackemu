import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import type { Topic } from "../api";
import { type AttributeRow, FifoIdFields, MessageAttributeRows, toAttributes } from "../MessageFields";

const TEMPLATE = '{"default": ""}';

/** The message to publish: subject, payload (JSON per protocol when structured), typed attributes and, for FIFO topics, the group and deduplication ids. */
export function PublishForm({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [subject, setSubject] = useState("");
  const [structured, setStructured] = useState(false);
  const [rows, setRows] = useState<AttributeRow[]>([]);
  const [groupId, setGroupId] = useState("");
  const [deduplicationId, setDeduplicationId] = useState("");
  const publish = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/aws/sns/topics/{name}/messages", {
          params: { path: { name: topic.name } },
          body: {
            message,
            subject: subject || undefined,
            structured,
            attributes: toAttributes(rows),
            groupId: groupId.trim() || undefined,
            deduplicationId: deduplicationId || undefined,
          },
        }),
      ),
  });

  const toggleStructured = (on: boolean) => {
    setStructured(on);
    if (on && !message.trim()) setMessage(TEMPLATE);
    if (!on && message === TEMPLATE) setMessage("");
  };
  const missingGroup = topic.fifo && !groupId.trim();

  return (
    <form
      className="flex max-w-2xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        publish.mutate();
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="subject">{t("aws.sns.subject")}</Label>
        <Input
          id="subject"
          autoComplete="off"
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={structured}
          onChange={(event) => toggleStructured(event.target.checked)}
        />
        {t("aws.sns.structured")}
      </label>
      <PayloadEditor
        value={message}
        onChange={setMessage}
        language={structured ? "json" : "text"}
        label={t("aws.sns.message")}
      />
      <MessageAttributeRows rows={rows} onChange={setRows} />
      {topic.fifo && (
        <FifoIdFields
          groupId={groupId}
          deduplicationId={deduplicationId}
          onGroupId={setGroupId}
          onDeduplicationId={setDeduplicationId}
        />
      )}
      {missingGroup && <p className="text-text-muted text-sm">{t("aws.sns.groupRequired")}</p>}
      <MutationError mutation={publish} />
      {publish.isSuccess && (
        <p role="status" className="text-success text-sm">
          {t("aws.sns.published", { id: publish.data.messageId })}
        </p>
      )}
      <Button type="submit" className="self-start" disabled={missingGroup || publish.isPending}>
        {t("aws.sns.publishButton")}
      </Button>
    </form>
  );
}
