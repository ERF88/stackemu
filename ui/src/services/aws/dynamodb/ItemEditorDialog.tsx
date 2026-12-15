import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { formatPayload } from "@/components/payload/payload-format";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { unwrap } from "../../api";
import { awsKeys, type Item, itemKey, parseLossless, sameKey, type Table } from "../api";

const EMPTY: Record<string, string> = { S: '""', N: "0", B: '{"$binary": ""}' };

/** Edits one item as tagged JSON, or a new item when `item` is absent. Saving stores the text as typed. */
export function ItemEditorDialog({
  table,
  item,
  open,
  onOpenChange,
}: {
  table: Table;
  item?: Item;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-2xl">
        <ItemForm table={table} item={item} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

// rendered only while the dialog is open, so each opening starts from the item as it is now
function ItemForm({ table, item, close }: { table: Table; item?: Item; close: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [text, setText] = useState(() => {
    if (item !== undefined) return JSON.stringify(item, null, 2);
    const keys = [table.partitionKey, table.sortKey].filter((key) => key !== undefined);
    return `{\n${keys.map((key) => `  ${JSON.stringify(key.name)}: ${EMPTY[key.type]}`).join(",\n")}\n}`;
  });
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PUT("/api/v1/services/aws/dynamodb/tables/{name}/items", {
          params: { path: { name: table.name } },
          // the text goes out as typed, so numbers keep every digit
          body: {},
          bodySerializer: () => text,
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: awsKeys.tables });
      close();
    },
  });

  const valid = formatPayload(text, "json").ok;
  const edited = valid ? parseLossless(text) : undefined;
  // only an object has a key; anything else is refused by the server with its own message
  const keyChanged =
    item !== undefined && itemKey(table, edited) !== undefined && !sameKey(table, edited, item);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{t(item === undefined ? "aws.dynamodb.newItem" : "aws.dynamodb.editItem")}</DialogTitle>
      </DialogHeader>
      <PayloadEditor value={text} onChange={setText} language="json" label={t("aws.dynamodb.item")} />
      <p className="text-text-muted text-xs">{t("aws.dynamodb.itemHelp")}</p>
      {keyChanged && <p className="text-warning text-sm">{t("aws.dynamodb.keyChanged")}</p>}
      <MutationError mutation={save} />
      <DialogFooter>
        <Button type="submit" disabled={!valid || save.isPending}>
          {t("aws.dynamodb.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
