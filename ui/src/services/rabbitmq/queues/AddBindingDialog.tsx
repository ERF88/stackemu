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
import { DEFAULT_EXCHANGE, rabbitKeys, useExchanges, useQueues } from "../api";

/** Binds a queue to an exchange: one side is fixed by the page, the other is chosen, with the routing key. */
export function AddBindingDialog({
  fixed,
  open,
  onOpenChange,
}: {
  fixed: { exchange: string } | { queue: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const id = useId();
  const [other, setOther] = useState("");
  const [routingKey, setRoutingKey] = useState("");
  const chooseExchange = "queue" in fixed;
  // both lists are read, but only the side to choose is shown
  const exchanges = useExchanges();
  const queues = useQueues();
  const loading = (chooseExchange ? exchanges : queues).isPending;
  const choices = (chooseExchange ? exchanges.data : queues.data)
    ?.map(({ name }) => name)
    .filter((name) => name !== DEFAULT_EXCHANGE);
  const add = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/rabbitmq/bindings", {
          body: chooseExchange
            ? { exchange: other, queue: fixed.queue, routingKey }
            : { exchange: fixed.exchange, queue: other, routingKey },
        }),
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rabbitKeys.queues }),
        queryClient.invalidateQueries({ queryKey: rabbitKeys.exchanges }),
      ]);
      change(false);
    },
  });
  // closing, by cancel or success, drops the draft and any error so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setOther("");
      setRoutingKey("");
      add.reset();
    }
    onOpenChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("rabbitmq.bindings.addTitle")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-other`}>
              {t(chooseExchange ? "rabbitmq.bindings.exchange" : "rabbitmq.bindings.queue")}
            </Label>
            <select
              id={`${id}-other`}
              className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
              value={other}
              onChange={(event) => setOther(event.target.value)}
              disabled={loading}
            >
              <option value="">
                {loading
                  ? t("rabbitmq.bindings.loading")
                  : t(chooseExchange ? "rabbitmq.bindings.chooseExchange" : "rabbitmq.bindings.chooseQueue")}
              </option>
              {choices?.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-key`}>{t("rabbitmq.bindings.routingKey")}</Label>
            <Input
              id={`${id}-key`}
              autoComplete="off"
              value={routingKey}
              onChange={(event) => setRoutingKey(event.target.value)}
            />
          </div>
          <MutationError mutation={add} />
          <DialogFooter>
            <Button type="submit" disabled={!other || add.isPending}>
              {t("rabbitmq.bindings.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
