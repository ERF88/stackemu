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
import { awsKeys } from "../api";

const TYPES = ["S", "N", "B"];

function KeyFields({
  label,
  name,
  type,
  onName,
  onType,
}: {
  label: string;
  name: string;
  type: string;
  onName: (name: string) => void;
  onType: (type: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex items-end gap-2">
      <div className="flex flex-1 flex-col gap-1.5">
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} autoComplete="off" value={name} onChange={(e) => onName(e.target.value)} />
      </div>
      <select
        aria-label={t("aws.dynamodb.keyType", { key: label })}
        className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
        value={type}
        onChange={(event) => onType(event.target.value)}
      >
        {TYPES.map((key) => (
          <option key={key} value={key}>
            {key}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Asks for a table name, a partition key and an optional sort key, and creates the table. */
export function CreateTableDialog({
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
  const [name, setName] = useState("");
  const [pk, setPk] = useState({ name: "", type: "S" });
  const [sk, setSk] = useState({ name: "", type: "S" });
  const create = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/aws/dynamodb/tables", {
          body: { name, partitionKey: pk, sortKey: sk.name ? sk : undefined },
        }),
      ),
    onSuccess: async () => {
      const created = name;
      await queryClient.invalidateQueries({ queryKey: awsKeys.tables });
      setName("");
      setPk({ name: "", type: "S" });
      setSk({ name: "", type: "S" });
      onOpenChange(false);
      onCreated(created);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("aws.dynamodb.createTable")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="table-name">{t("common.name")}</Label>
            <Input
              id="table-name"
              autoComplete="off"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <KeyFields
            label={t("aws.dynamodb.partitionKey")}
            name={pk.name}
            type={pk.type}
            onName={(next) => setPk({ ...pk, name: next })}
            onType={(type) => setPk({ ...pk, type })}
          />
          <KeyFields
            label={t("aws.dynamodb.sortKey")}
            name={sk.name}
            type={sk.type}
            onName={(next) => setSk({ ...sk, name: next })}
            onType={(type) => setSk({ ...sk, type })}
          />
          <MutationError mutation={create} />
          <DialogFooter>
            <Button type="submit" disabled={!name || !pk.name || create.isPending}>
              {t("common.createSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
