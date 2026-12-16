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
import { rabbitKeys } from "../api";

/** Asks for a name, a type and whether the queue survives a restart, and declares it. */
export function CreateQueueDialog({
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
  const [type, setType] = useState<"classic" | "quorum">("classic");
  const [durable, setDurable] = useState(true);
  // RabbitMQ refuses a quorum queue that is not durable
  const quorum = type === "quorum";
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/rabbitmq/queues", { body: { name, type, durable: quorum || durable } }),
      ),
    onSuccess: async () => {
      const created = name;
      await queryClient.invalidateQueries({ queryKey: rabbitKeys.queues });
      change(false);
      onCreated(created);
    },
  });
  // closing, by cancel or success, drops the draft and any error so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setName("");
      setType("classic");
      setDurable(true);
      create.reset();
    }
    onOpenChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("rabbitmq.queue.create")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-name`}>{t("common.name")}</Label>
            <Input
              id={`${id}-name`}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-type`}>{t("rabbitmq.queue.type")}</Label>
            <select
              id={`${id}-type`}
              className="h-8 w-40 rounded-md border border-border bg-surface px-2 text-sm"
              value={type}
              onChange={(event) => {
                const next = event.target.value as "classic" | "quorum";
                setType(next);
                if (next === "quorum") setDurable(true);
              }}
            >
              <option value="classic">{t("rabbitmq.queue.classic")}</option>
              <option value="quorum">{t("rabbitmq.queue.quorum")}</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-durable`} className="flex items-center gap-2">
              <input
                id={`${id}-durable`}
                type="checkbox"
                checked={quorum || durable}
                disabled={quorum}
                aria-describedby={quorum ? `${id}-durable-hint` : undefined}
                onChange={(event) => setDurable(event.target.checked)}
              />
              {t("rabbitmq.queue.durableOption")}
            </Label>
            {quorum && (
              <p id={`${id}-durable-hint`} className="text-text-muted text-xs">
                {t("rabbitmq.queue.quorumDurable")}
              </p>
            )}
          </div>
          <MutationError mutation={create} />
          <DialogFooter>
            <Button type="submit" disabled={name === "" || create.isPending}>
              {t("common.createSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
