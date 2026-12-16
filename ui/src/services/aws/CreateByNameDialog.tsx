import { type QueryKey, useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Asks for a name and creates a bucket, queue or topic with it; `invalidate` is the list that then shows it. */
export function CreateByNameDialog({
  open,
  onOpenChange,
  title,
  hint,
  create,
  invalidate,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  hint?: string;
  create: (name: string) => Promise<unknown>;
  invalidate: QueryKey;
  /** Called with the name once it exists and the dialog has closed. */
  onCreated: (name: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const id = useId();
  const [name, setName] = useState("");
  const mutation = useMutation({
    mutationFn: () => create(name),
    onSuccess: async () => {
      const created = name;
      await queryClient.invalidateQueries({ queryKey: invalidate });
      change(false);
      onCreated(created);
    },
  });
  // closing, by cancel or success, drops the draft and any error so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setName("");
      mutation.reset();
    }
    onOpenChange(next);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>{t("common.name")}</Label>
            <Input
              id={id}
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {hint && <p className="text-text-muted text-xs">{hint}</p>}
          </div>
          <MutationError mutation={mutation} />
          <DialogFooter>
            <Button type="submit" disabled={!name || mutation.isPending}>
              {t("common.createSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
