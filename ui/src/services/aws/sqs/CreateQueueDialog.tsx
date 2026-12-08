import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { awsKeys, toProblem, unwrap } from "../api";

/** Asks for a queue name and creates the queue; a name ending in .fifo makes a FIFO queue. */
export function CreateQueueDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/api/v1/services/aws/sqs/queues", { body: { name } })),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: awsKeys.queues });
      setName("");
      onOpenChange(false);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) create.reset();
        onOpenChange(next);
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("aws.sqs.createQueue")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="queue-name">{t("aws.sqs.queueName")}</Label>
            <Input
              id="queue-name"
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <p className="text-text-muted text-xs">{t("aws.sqs.queueNameHint")}</p>
          </div>
          {create.isError && (
            <p role="alert" className="text-danger text-sm">
              {toProblem(create.error)}
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={!name || create.isPending}>
              {t("aws.sqs.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
