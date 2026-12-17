import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceList } from "@/components/resource/ResourceList";
import { useEventStream } from "@/features/overview/useEventStream";
import { usePlatform } from "@/features/overview/usePlatform";
import { problemKind, toProblem } from "./api";

/** The page of a resource: its name is one segment, since a name may hold "/", "?", "#" or "%". */
export const resourcePath = (base: string, name: string) => `${base}/${encodeURIComponent(name)}`;

export type ServiceGroup = {
  id: string;
  label: string;
  query: { isPending: boolean; isError: boolean; error: unknown };
  names?: string[];
  /** What a row shows instead of its name, by name; the link still uses the name. */
  labels?: Record<string, string>;
  /** A note shown at the end of a name's row, by name. */
  badges?: Record<string, ReactNode>;
  create?: { label: string; onClick: () => void };
  /** Where the page of a name lives: `${base}/${name}`. */
  base: string;
};

/**
 * What every service console shares: its resources in a list beside the page for the chosen one, a screen that says
 * when the service is not ready and opens by itself once it is, and a note for each list that failed. The queries of a
 * service are keyed under its id, so they are fetched again when it turns ready.
 */
export function ServiceLayout({
  serviceId,
  serviceName,
  groups,
  filterLabel,
  header,
  children,
}: {
  serviceId: string;
  serviceName: string;
  groups: ServiceGroup[];
  filterLabel: string;
  /** Shown above the page of the chosen resource, e.g. links that apply to the whole service. */
  header?: ReactNode;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  // the platform view, kept live, says when the service comes up; the lists that failed meanwhile are fetched again
  useEventStream();
  const platform = usePlatform();
  const current = platform.data?.services.find((service) => service.id === serviceId);
  const up = current?.status === "ready" || current?.status === "degraded";

  const notReady = groups.find(({ query }) => problemKind(query.error) === "service-not-ready");
  // a not-ready answer can also land after the service turned ready, from a request sent before
  const stale = up && notReady !== undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: stale re-runs the refetch for such a late answer
  useEffect(() => {
    if (up)
      void queryClient.invalidateQueries({
        queryKey: [serviceId],
        predicate: (query) => query.state.status === "error",
      });
  }, [up, stale, queryClient, serviceId]);

  if (notReady) {
    const next = !platform.data
      ? null
      : !current
        ? t("service.notReady.undeclared", { id: serviceId })
        : current.status === "failed"
          ? t("service.notReady.failed")
          : t("service.notReady.starting", { name: serviceName });
    return (
      <div className="p-6">
        <ErrorState
          title={t("service.unavailable", { name: serviceName })}
          cause={
            <>
              <p>{toProblem(notReady.query.error)}</p>
              {next && <p className="text-text-muted">{next}</p>}
            </>
          }
          action={
            <Link to="/" className="text-accent-text underline">
              {t("service.backToOverview")}
            </Link>
          }
        />
      </div>
    );
  }

  const failures = groups.filter(({ query }) => query.isError);
  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="max-h-72 shrink-0 overflow-y-auto border-b p-3 md:max-h-none md:w-64 md:border-r md:border-b-0">
        <ResourceList
          groups={groups.map(({ id, label, names, labels, badges, create, base }) => ({
            id,
            label,
            items: (names ?? []).map((name) => ({
              id: name,
              label: labels?.[name] ?? name,
              to: resourcePath(base, name),
              badge: badges?.[name],
            })),
            create,
          }))}
          filterLabel={filterLabel}
          loading={groups.some(({ query }) => query.isPending)}
        />
        {failures.length > 0 && (
          <div role="alert" className="mt-3 flex flex-col gap-1 text-danger text-sm">
            {failures.map(({ id, label, query }) => (
              <p key={id}>{t("service.groupFailed", { group: label, cause: toProblem(query.error) })}</p>
            ))}
          </div>
        )}
      </aside>
      <div className="min-w-0 flex-1 p-4 md:p-6">
        {header}
        <Outlet />
      </div>
      {children}
    </div>
  );
}
