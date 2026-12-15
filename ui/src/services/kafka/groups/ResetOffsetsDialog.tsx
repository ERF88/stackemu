import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { kafkaKeys } from "../api";

type Draft = { to: "earliest" | "latest" | "timestamp"; time: string };
const FRESH: Draft = { to: "earliest", time: "" };

/** Moves a group's offsets on one topic to the start, the end or a time; the group's name is typed to confirm. */
export function ResetOffsetsDialog({
  group,
  topic,
  blockedBy,
}: {
  group: string;
  topic: string;
  /** Id of the text explaining why the group cannot be reset now, when it cannot. */
  blockedBy?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(FRESH);
  const timestamp = new Date(draft.time).getTime();
  const reset = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/kafka/groups/{group}/offsets/reset", {
          params: { path: { group } },
          body: { topic, to: draft.to, ...(draft.to === "timestamp" && { timestamp }) },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: kafkaKeys.group(group) }),
        queryClient.invalidateQueries({ queryKey: kafkaKeys.topic(topic) }),
      ]),
  });

  const label = t("kafka.group.resetOffsets");

  const choices = [
    ["earliest", t("kafka.group.earliest")],
    ["latest", t("kafka.group.latest")],
    ["timestamp", t("kafka.group.atTime")],
  ] as const;
  return (
    <ConfirmDialog
      title={t("kafka.group.resetTitle", { topic })}
      description={
        <div className="flex flex-col gap-3">
          <p>{t("kafka.group.resetDescription", { group, topic })}</p>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm">{t("kafka.group.resetTo")}</legend>
            {choices.map(([to, text]) => (
              <div key={to} className="flex items-center gap-2">
                <input
                  id={`reset-${to}`}
                  type="radio"
                  name="reset-to"
                  checked={draft.to === to}
                  onChange={() => setDraft({ ...draft, to })}
                />
                <Label htmlFor={`reset-${to}`}>{text}</Label>
              </div>
            ))}
            {draft.to === "timestamp" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reset-time">{t("kafka.group.time")}</Label>
                <Input
                  id="reset-time"
                  type="datetime-local"
                  value={draft.time}
                  onChange={(event) => setDraft({ ...draft, time: event.target.value })}
                />
              </div>
            )}
          </fieldset>
          {/* a member that joins while the dialog is open blocks the reset; the dialog stays and says why */}
          {blockedBy && (
            <p role="alert" className="text-danger text-sm">
              {t("kafka.group.resetBlocked")}
            </p>
          )}
          <MutationError mutation={reset} />
        </div>
      }
      confirmLabel={label}
      typeToConfirm={group}
      disabled={blockedBy !== undefined || (draft.to === "timestamp" && Number.isNaN(timestamp))}
      onConfirm={() => reset.mutateAsync()}
      onClose={() => {
        setDraft(FRESH);
        reset.reset();
      }}
      trigger={
        <Button variant="outline" disabled={blockedBy !== undefined} aria-describedby={blockedBy}>
          {label}
        </Button>
      }
    />
  );
}
