import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MutationError } from "@/components/feedback/MutationError";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toProblem, unwrap } from "../../api";
import { awsKeys, type Item, itemKey, type Table, useItems, useTables } from "../api";
import { ItemEditorDialog } from "./ItemEditorDialog";

/** A key value for display: strings unquoted, binary as its base64 text, everything else as JSON. */
const show = (value: unknown) => {
  if (typeof value === "string") return value;
  const binary = (value as { $binary?: unknown } | null)?.$binary;
  return typeof binary === "string" ? binary : JSON.stringify(value);
};

function ItemRow({ table, item }: { table: Table; item: Item }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/services/aws/dynamodb/tables/{name}/items", {
          params: { path: { name: table.name }, query: { key: itemKey(table, item) ?? "" } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: awsKeys.tables }),
  });
  const keyNames = [table.partitionKey.name, table.sortKey?.name];
  const named = {
    key: [item[table.partitionKey.name], ...(table.sortKey ? [item[table.sortKey.name]] : [])]
      .map(show)
      .join(" / "),
  };
  const rest = Object.fromEntries(Object.entries(item).filter(([name]) => !keyNames.includes(name)));

  return (
    <tr className="border-t align-top">
      <td className="py-2 pr-3">{show(item[table.partitionKey.name])}</td>
      {table.sortKey && <td className="py-2 pr-3">{show(item[table.sortKey.name])}</td>}
      <td className="break-all py-2 pr-3 font-mono text-xs">{JSON.stringify(rest)}</td>
      <td className="whitespace-nowrap py-2 text-right">
        <Button
          variant="outline"
          size="sm"
          aria-label={t("aws.dynamodb.editNamed", named)}
          onClick={() => setEditing(true)}
        >
          {t("aws.dynamodb.edit")}
        </Button>{" "}
        <ConfirmDialog
          title={t("aws.dynamodb.deleteItem")}
          description={
            <>
              <p>{t("aws.dynamodb.deleteItemDescription")}</p>
              <MutationError mutation={remove} />
            </>
          }
          confirmLabel={t("aws.dynamodb.deleteItem")}
          onConfirm={() => remove.mutateAsync()}
          trigger={
            <Button variant="outline" size="sm" aria-label={t("aws.dynamodb.deleteNamed", named)}>
              {t("aws.dynamodb.delete")}
            </Button>
          }
        />
        <ItemEditorDialog table={table} item={item} open={editing} onOpenChange={setEditing} />
      </td>
    </tr>
  );
}

/** A table: its key schema, its items a page at a time, editing items and delete. */
export function TablePage({ table }: { table: string }) {
  // keyed so that moving to another table never carries dialogs or pages over
  return <TableView key={table} name={table} />;
}

function TableView({ name }: { name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const tables = useTables();
  const items = useItems(name);
  const [creating, setCreating] = useState(false);

  const removeTable = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/api/v1/services/aws/dynamodb/tables/{name}", { params: { path: { name } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/aws" });
      await queryClient.invalidateQueries({ queryKey: awsKeys.tables });
    },
  });

  const error = tables.error ?? items.error;
  if (error) return <ErrorState title={t("aws.dynamodb.loadFailed")} cause={toProblem(error)} />;
  const table = tables.data?.find((candidate) => candidate.name === name);
  if (!tables.data || !items.data) return <Skeleton className="h-32" />;
  if (!table) return <ErrorState title={t("aws.dynamodb.loadFailed")} cause={name} />;

  const keySchema = [
    t("aws.dynamodb.partitionKeyIs", { name: table.partitionKey.name, type: table.partitionKey.type }),
    table.sortKey && t("aws.dynamodb.sortKeyIs", { name: table.sortKey.name, type: table.sortKey.type }),
    t("aws.dynamodb.itemCount", { count: table.itemCount }),
  ];
  const rows = items.data.pages.flatMap((page) => page.items);

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("aws.groups.dynamodb") }, { label: name }]}
        title={name}
        actions={
          <ConfirmDialog
            title={t("aws.dynamodb.deleteTable")}
            description={
              <>
                <p>{t("aws.dynamodb.deleteTableDescription", { name })}</p>
                <MutationError mutation={removeTable} />
              </>
            }
            confirmLabel={t("aws.dynamodb.deleteTable")}
            typeToConfirm={name}
            onConfirm={() => removeTable.mutateAsync()}
            trigger={<Button variant="danger">{t("aws.dynamodb.deleteTable")}</Button>}
          />
        }
      />
      <p className="text-sm text-text-muted">{keySchema.filter(Boolean).join(" · ")}</p>
      <div className="flex items-center gap-3">
        <h2 className="font-semibold">{t("aws.dynamodb.items")}</h2>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setCreating(true)}>
          {t("aws.dynamodb.newItem")}
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-text-muted">{t("aws.dynamodb.noItems")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="py-1 pr-3 font-medium">{table.partitionKey.name}</th>
                {table.sortKey && <th className="py-1 pr-3 font-medium">{table.sortKey.name}</th>}
                <th className="py-1 pr-3 font-medium">{t("aws.dynamodb.attributes")}</th>
                <th>
                  <span className="sr-only">{t("aws.dynamodb.actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <ItemRow key={itemKey(table, item)} table={table} item={item} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {items.hasNextPage && (
        <Button
          variant="outline"
          className="self-start"
          disabled={items.isFetchingNextPage}
          onClick={() => items.fetchNextPage()}
        >
          {t("aws.dynamodb.loadMore")}
        </Button>
      )}
      <ItemEditorDialog table={table} open={creating} onOpenChange={setCreating} />
    </section>
  );
}
