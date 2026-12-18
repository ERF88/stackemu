import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MutationError } from "@/components/feedback/MutationError";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toProblem } from "../../api";
import { useDeleteMock, useMock, useUpdateMock } from "../api";
import { MockEditor } from "./MockEditor";
import { toForm } from "./mockForm";

/** The folder file a mapping was imported from, when it was. */
const sourceOf = (mapping: Record<string, unknown>) => {
  const stackemu = (mapping.metadata as { stackemu?: { source?: unknown } } | undefined)?.stackemu;
  return typeof stackemu?.source === "string" ? stackemu.source : undefined;
};

/** One mock: edited as a form or JSON, deleted after a confirmation. */
export function MockPage({ mock }: { mock: string }) {
  // keyed so that moving to another mock never carries the editor's state over
  return <MockView key={mock} id={mock} />;
}

function MockView({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const query = useMock(id);
  const update = useUpdateMock(id);
  const remove = useDeleteMock();

  if (query.isError)
    return (
      <ErrorState
        title={
          (query.error as { status?: number } | null)?.status === 404
            ? t("wiremock.mock.notFound")
            : t("wiremock.mock.loadFailed")
        }
        cause={toProblem(query.error)}
      />
    );
  if (query.isPending) return <Skeleton className="h-32" />;

  const mapping = query.data;
  const { form } = toForm(mapping);
  const label = form.name || `${form.method} ${form.url}`;
  const source = sourceOf(mapping);

  return (
    <article className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("wiremock.mock.breadcrumb"), to: "/services/wiremock" }, { label }]}
        title={label}
        status={source !== undefined && <Badge>{t("wiremock.mock.fromFolder")}</Badge>}
        actions={
          <ConfirmDialog
            title={t("wiremock.mock.deleteTitle")}
            description={
              <>
                <p>{t("wiremock.mock.deleteDescription", { name: label })}</p>
                <MutationError mutation={remove} />
              </>
            }
            confirmLabel={t("wiremock.mock.deleteTitle")}
            onConfirm={async () => {
              await remove.mutateAsync(id);
              await navigate({ to: "/services/wiremock" });
            }}
            trigger={<Button variant="danger">{t("wiremock.mock.delete")}</Button>}
          />
        }
      />
      {source !== undefined && (
        <p className="rounded-md border border-border bg-surface-muted p-3 text-sm">
          {t("wiremock.mock.folderNotice", { source })}
        </p>
      )}
      <MockEditor
        initial={mapping}
        saving={update.isPending}
        error={update.error ?? undefined}
        onSave={(next) => update.mutate(next)}
        onEdit={() => !update.isPending && update.reset()}
      />
      {update.isSuccess && <p role="status">{t("wiremock.mock.saved")}</p>}
    </article>
  );
}
