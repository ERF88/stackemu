import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * A destructive confirmation. With `typeToConfirm` the button stays disabled until that text is typed.
 * The dialog closes once `onConfirm` resolves; if it rejects the dialog stays open and the caller reports the error.
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  typeToConfirm,
  onConfirm,
  trigger,
}: {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  typeToConfirm?: string;
  // biome-ignore lint/suspicious/noConfusingVoidType: callers pass plain handlers as well as async ones
  onConfirm: () => Promise<unknown> | void;
  trigger: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);

  const confirm = async () => {
    setPending(true);
    try {
      await onConfirm();
      setOpen(false);
      setTyped("");
    } catch {
      // the caller reports the failure; the dialog stays open so the action can be retried
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTyped("");
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div>{description}</div>
          </DialogDescription>
        </DialogHeader>
        {typeToConfirm && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-text">{t("common.typeToConfirm", { text: typeToConfirm })}</Label>
            <Input
              id="confirm-text"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("common.cancel")}</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={pending || (typeToConfirm !== undefined && typed !== typeToConfirm)}
            onClick={confirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
