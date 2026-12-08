import { useMutation } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type Topic, toProblem, unwrap } from "../api";

const TYPES = ["String", "Number", "Binary"];
const TEMPLATE = '{"default": ""}';
type Row = { name: string; type: string; value: string };

/** The message to publish: subject, payload (JSON per protocol when structured), typed attributes and, for FIFO topics, the group and deduplication ids. */
export function PublishForm({ topic }: { topic: Topic }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");
  const [subject, setSubject] = useState("");
  const [structured, setStructured] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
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
            attributes: Object.fromEntries(
              rows.filter((row) => row.name).map(({ name, ...attribute }) => [name, attribute]),
            ),
            groupId: groupId || undefined,
            deduplicationId: deduplicationId || undefined,
          },
        }),
      ),
  });

  const update = (index: number, change: Partial<Row>) =>
    setRows(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  const toggleStructured = (on: boolean) => {
    setStructured(on);
    if (on && !message.trim()) setMessage(TEMPLATE);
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
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place and removed by index
        <div key={index} className="flex items-center gap-2">
          <Input
            aria-label={t("aws.sns.attributeName")}
            placeholder={t("aws.sns.attributeName")}
            value={row.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <select
            aria-label={t("aws.sns.attributeType")}
            className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
            value={row.type}
            onChange={(event) => update(index, { type: event.target.value })}
          >
            {TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <Input
            aria-label={t("aws.sns.attributeValue")}
            placeholder={t("aws.sns.attributeValue")}
            value={row.value}
            onChange={(event) => update(index, { value: event.target.value })}
          />
          <Button
            variant="outline"
            size="sm"
            aria-label={t("aws.sns.removeAttribute")}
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
        {t("aws.sns.addAttribute")}
      </Button>
      {topic.fifo && (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="group-id">{t("aws.sns.groupId")}</Label>
            <Input
              id="group-id"
              autoComplete="off"
              value={groupId}
              onChange={(event) => setGroupId(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dedup-id">{t("aws.sns.deduplicationId")}</Label>
            <Input
              id="dedup-id"
              autoComplete="off"
              value={deduplicationId}
              onChange={(event) => setDeduplicationId(event.target.value)}
            />
          </div>
        </div>
      )}
      {missingGroup && <p className="text-text-muted text-sm">{t("aws.sns.groupRequired")}</p>}
      {publish.isError && (
        <p role="alert" className="text-danger text-sm">
          {toProblem(publish.error)}
        </p>
      )}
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
