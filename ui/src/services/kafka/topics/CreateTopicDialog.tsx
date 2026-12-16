import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { kafkaKeys } from "../api";

const HOUR_MS = 3_600_000;

/** Asks for a name, a number of partitions and, optionally, how many hours to keep messages, and creates the topic. */
export function CreateTopicDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the name once it exists and the dialog has closed. */
  onCreated: (name: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const id = useId();
  const [name, setName] = useState("");
  const [partitions, setPartitions] = useState("1");
  const [hours, setHours] = useState("");
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/kafka/topics", {
          body: {
            name,
            partitions: Number(partitions),
            retentionMs: hours === "" ? undefined : Math.round(Number(hours) * HOUR_MS),
          },
        }),
      ),
    onSuccess: async () => {
      const created = name;
      await queryClient.invalidateQueries({ queryKey: kafkaKeys.topics });
      change(false);
      onCreated(created);
    },
  });
  // closing, by cancel or success, drops the draft and any error so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setName("");
      setPartitions("1");
      setHours("");
      create.reset();
    }
    onOpenChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };
  const badPartitions = !(Number.isInteger(Number(partitions)) && Number(partitions) >= 1);
  const valid = name !== "" && !badPartitions && (hours === "" || Number(hours) > 0);

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("kafka.topic.createTopic")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-name`}>{t("common.name")}</Label>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-partitions`}>{t("kafka.topic.partitionCount")}</Label>
            <Input
              id={`${id}-partitions`}
              type="number"
              min={1}
              step={1}
              className="w-28"
              value={partitions}
              onChange={(e) => setPartitions(e.target.value)}
              aria-invalid={badPartitions}
              aria-describedby={badPartitions ? `${id}-partitions-hint` : undefined}
            />
            {badPartitions && (
              <p id={`${id}-partitions-hint`} className="text-danger text-xs">
                {t("kafka.topic.partitionsNeeded")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-hours`}>{t("kafka.topic.retentionHours")}</Label>
            <Input
              id={`${id}-hours`}
              type="number"
              min={0}
              className="w-28"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
            <p className="text-text-muted text-xs">{t("kafka.topic.retentionHint")}</p>
          </div>
          <MutationError mutation={create} />
          <DialogFooter>
            <Button type="submit" disabled={!valid || create.isPending}>
              {t("common.createSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
