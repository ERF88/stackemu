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

const TYPES = ["direct", "fanout", "topic", "headers"] as const;

/** Asks for a name, a type and whether the exchange survives a restart, and declares it. */
export function CreateExchangeDialog({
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
  const [type, setType] = useState<(typeof TYPES)[number]>("direct");
  const [durable, setDurable] = useState(true);
  const create = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/api/v1/services/rabbitmq/exchanges", { body: { name, type, durable } })),
    onSuccess: async () => {
      const created = name;
      await queryClient.invalidateQueries({ queryKey: rabbitKeys.exchanges });
      change(false);
      onCreated(created);
    },
  });
  // closing, by cancel or success, drops the draft and any error so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setName("");
      setType("direct");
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
            <DialogTitle>{t("rabbitmq.exchange.create")}</DialogTitle>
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
            <Label htmlFor={`${id}-type`}>{t("rabbitmq.exchange.type")}</Label>
            <select
              id={`${id}-type`}
              className="h-8 w-40 rounded-md border border-border bg-surface px-2 text-sm"
              value={type}
              onChange={(event) => setType(event.target.value as (typeof TYPES)[number])}
            >
              {TYPES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>
          <Label htmlFor={`${id}-durable`} className="flex items-center gap-2">
            <input
              id={`${id}-durable`}
              type="checkbox"
              checked={durable}
              onChange={(event) => setDurable(event.target.checked)}
            />
            {t("rabbitmq.exchange.durableOption")}
          </Label>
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
