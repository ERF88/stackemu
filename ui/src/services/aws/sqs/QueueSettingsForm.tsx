import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { awsKeys, type Queue } from "../api";

/** The attributes the platform lets the console change. */
const EDITABLE = [
  "VisibilityTimeout",
  "MessageRetentionPeriod",
  "DelaySeconds",
  "ReceiveMessageWaitTimeSeconds",
  "MaximumMessageSize",
  "RedrivePolicy",
];
const FIFO_ONLY = ["ContentBasedDeduplication"];

/** Edits the queue's attributes; only the ones that changed are sent. */
export function QueueSettingsForm({ queue }: { queue: Queue }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const changes = Object.fromEntries(
    Object.entries(draft).filter(([name, value]) => value !== (queue.attributes[name] ?? "")),
  );
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH("/api/v1/services/aws/sqs/queues/{name}", {
          params: { path: { name: queue.name } },
          body: { attributes: changes },
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(awsKeys.queue(queue.name), saved);
      setDraft({});
    },
  });

  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      {[...EDITABLE, ...(queue.fifo ? FIFO_ONLY : [])].map((name) => (
        <div key={name} className="flex flex-col gap-1.5">
          <Label htmlFor={`attr-${name}`}>
            {t(`aws.sqs.attributes.${name}`)}{" "}
            <code className="font-normal text-text-muted text-xs">{name}</code>
          </Label>
          <Input
            id={`attr-${name}`}
            autoComplete="off"
            value={draft[name] ?? queue.attributes[name] ?? ""}
            onChange={(event) => setDraft({ ...draft, [name]: event.target.value })}
          />
        </div>
      ))}
      <MutationError mutation={save} />
      {save.isSuccess && Object.keys(draft).length === 0 && (
        <p role="status" className="text-success text-sm">
          {t("aws.sqs.saved")}
        </p>
      )}
      <Button
        type="submit"
        className="self-start"
        disabled={Object.keys(changes).length === 0 || save.isPending}
      >
        {t("aws.sqs.save")}
      </Button>
    </form>
  );
}
