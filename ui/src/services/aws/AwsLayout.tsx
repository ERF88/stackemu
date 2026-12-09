import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceList } from "@/components/resource/ResourceList";
import { useEventStream } from "@/features/overview/useEventStream";
import { usePlatform } from "@/features/overview/usePlatform";
import { awsKeys, problemKind, toProblem, unwrap, useBuckets, useQueues, useTables, useTopics } from "./api";
import { CreateByNameDialog } from "./CreateByNameDialog";
import { CreateTableDialog } from "./dynamodb/CreateTableDialog";

const BASE = "/services/aws";

/** The AWS console: every bucket, queue, topic and table in a list beside the page for the chosen one. */
export function AwsLayout() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState<"s3" | "sqs" | "sns" | "dynamodb" | null>(null);
  const buckets = useBuckets();
  const queues = useQueues();
  const topics = useTopics();
  const tables = useTables();

  // the platform view, kept live, says when AWS comes up; the lists that failed meanwhile are fetched again
  useEventStream();
  const platform = usePlatform();
  const aws = platform.data?.services.find((service) => service.id === "aws");
  const up = aws?.status === "ready" || aws?.status === "degraded";

  const lists = [
    { id: "s3", label: t("aws.groups.s3"), query: buckets, names: buckets.data?.map((b) => b.name) },
    { id: "sqs", label: t("aws.groups.sqs"), query: queues, names: queues.data?.map((q) => q.name) },
    { id: "sns", label: t("aws.groups.sns"), query: topics, names: topics.data?.map((topic) => topic.name) },
    {
      id: "dynamodb",
      label: t("aws.groups.dynamodb"),
      query: tables,
      names: tables.data?.map((table) => table.name),
    },
  ] as const;

  const notReady = lists.find(({ query }) => problemKind(query.error) === "service-not-ready");
  // a not-ready answer can also land after AWS turned ready, from a request sent before
  const stale = up && notReady !== undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: stale re-runs the refetch for such a late answer
  useEffect(() => {
    if (up)
      void queryClient.invalidateQueries({
        queryKey: ["aws"],
        predicate: (query) => query.state.status === "error",
      });
  }, [up, stale, queryClient]);

  if (notReady) {
    const next = !platform.data
      ? null
      : !aws
        ? t("aws.notReady.undeclared")
        : aws.status === "failed"
          ? t("aws.notReady.failed")
          : t("aws.notReady.starting");
    return (
      <div className="p-6">
        <ErrorState
          title={t("aws.unavailable")}
          cause={
            <>
              <p>{toProblem(notReady.query.error)}</p>
              {next && <p className="text-text-muted">{next}</p>}
            </>
          }
          action={
            <Link to="/" className="text-accent-text underline">
              {t("aws.backToOverview")}
            </Link>
          }
        />
      </div>
    );
  }

  const failures = lists.filter(({ query }) => query.isError);
  const groups = lists.map(({ id, label, names }) => ({
    id,
    label,
    items: (names ?? []).map((name) => ({ id: name, label: name, to: `${BASE}/${id}/${name}` })),
    onCreate: () => setCreating(id),
  }));
  const close = (open: boolean) => {
    if (!open) setCreating(null);
  };

  return (
    <div className="flex min-h-full">
      <aside className="w-64 shrink-0 border-r p-3">
        <ResourceList
          groups={groups}
          filterLabel={t("aws.filter")}
          loading={lists.some(({ query }) => query.isPending)}
        />
        {failures.length > 0 && (
          <div role="alert" className="mt-3 flex flex-col gap-1 text-danger text-sm">
            {failures.map(({ id, label, query }) => (
              <p key={id}>{t("aws.groupFailed", { group: label, cause: toProblem(query.error) })}</p>
            ))}
          </div>
        )}
      </aside>
      <div className="min-w-0 flex-1 p-6">
        <Outlet />
      </div>
      <CreateByNameDialog
        open={creating === "s3"}
        onOpenChange={close}
        title={t("aws.s3.createBucket")}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/s3/buckets", { body: { name } }))}
        invalidate={awsKeys.buckets}
      />
      <CreateByNameDialog
        open={creating === "sqs"}
        onOpenChange={close}
        title={t("aws.sqs.createQueue")}
        hint={t("aws.sqs.queueNameHint")}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/sqs/queues", { body: { name } }))}
        invalidate={awsKeys.queues}
      />
      <CreateByNameDialog
        open={creating === "sns"}
        onOpenChange={close}
        title={t("aws.sns.createTopic")}
        hint={t("aws.sns.topicNameHint")}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/sns/topics", { body: { name } }))}
        invalidate={awsKeys.topics}
      />
      <CreateTableDialog open={creating === "dynamodb"} onOpenChange={close} />
    </div>
  );
}
