import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { toProblem } from "../../api";
import { type Mapping, mockPath, useCreateMock, useRequest } from "../api";
import { MockEditor } from "./MockEditor";
import { blankMock, fromRequest } from "./mockForm";

function Creator({ initial }: { initial: Mapping }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateMock();
  return (
    <MockEditor
      initial={initial}
      saving={create.isPending}
      error={create.error ?? undefined}
      saveLabel={t("common.createSubmit")}
      onSave={(mapping) =>
        create.mutate(mapping, { onSuccess: (created) => navigate({ to: mockPath(String(created.id)) }) })
      }
    />
  );
}

function FromRequest({ request }: { request: string }) {
  const { t } = useTranslation();
  const details = useRequest(request);
  if (details.isError)
    return <ErrorState title={t("wiremock.request.loadFailed")} cause={toProblem(details.error)} />;
  if (details.isPending) return <Skeleton className="h-32" />;
  return <Creator initial={fromRequest(details.data)} />;
}

/** A new mock, blank or starting from a journal request; once created, its page opens. */
export function NewMockPage({ from }: { from?: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[
          { label: t("wiremock.mock.breadcrumb"), to: "/services/wiremock" },
          { label: t("wiremock.mock.new") },
        ]}
        title={t("wiremock.mock.new")}
      />
      {from === undefined ? <Creator initial={blankMock()} /> : <FromRequest request={from} />}
    </div>
  );
}
