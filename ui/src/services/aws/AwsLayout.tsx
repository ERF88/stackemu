import { Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceList } from "@/components/resource/ResourceList";
import { toProblem, useBuckets, useQueues, useTables, useTopics } from "./api";
import { CreateTableDialog } from "./dynamodb/CreateTableDialog";
import { CreateBucketDialog } from "./s3/CreateBucketDialog";
import { CreateTopicDialog } from "./sns/CreateTopicDialog";
import { CreateQueueDialog } from "./sqs/CreateQueueDialog";

const BASE = "/services/aws";

/** The AWS console: every bucket, queue, topic and table in a list beside the page for the chosen one. */
export function AwsLayout() {
  const { t } = useTranslation();
  const buckets = useBuckets();
  const [creatingBucket, setCreatingBucket] = useState(false);
  const [creatingQueue, setCreatingQueue] = useState(false);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const [creatingTable, setCreatingTable] = useState(false);
  const queues = useQueues();
  const topics = useTopics();
  const tables = useTables();

  const failed = [buckets, queues, topics, tables].find((query) => query.isError);
  if (failed)
    return (
      <div className="p-6">
        <ErrorState
          title={t("aws.unavailable")}
          cause={toProblem(failed.error)}
          action={
            <Link to="/" className="text-accent-text underline">
              {t("aws.backToOverview")}
            </Link>
          }
        />
      </div>
    );

  const group = (id: string, label: string, names: string[] | undefined, onCreate?: () => void) => ({
    id,
    label,
    items: (names ?? []).map((name) => ({ id: name, label: name, to: `${BASE}/${id}/${name}` })),
    onCreate,
  });
  const groups = [
    group(
      "s3",
      t("aws.groups.s3"),
      buckets.data?.map((b) => b.name),
      () => setCreatingBucket(true),
    ),
    group(
      "sqs",
      t("aws.groups.sqs"),
      queues.data?.map((q) => q.name),
      () => setCreatingQueue(true),
    ),
    group(
      "sns",
      t("aws.groups.sns"),
      topics.data?.map((topic) => topic.name),
      () => setCreatingTopic(true),
    ),
    group(
      "dynamodb",
      t("aws.groups.dynamodb"),
      tables.data?.map((table) => table.name),
      () => setCreatingTable(true),
    ),
  ];

  return (
    <div className="flex min-h-full">
      <aside className="w-64 shrink-0 border-r p-3">
        <ResourceList
          groups={groups}
          filterLabel={t("aws.filter")}
          loading={[buckets, queues, topics, tables].some((query) => query.isPending)}
        />
      </aside>
      <div className="min-w-0 flex-1 p-6">
        <Outlet />
      </div>
      <CreateBucketDialog open={creatingBucket} onOpenChange={setCreatingBucket} />
      <CreateQueueDialog open={creatingQueue} onOpenChange={setCreatingQueue} />
      <CreateTopicDialog open={creatingTopic} onOpenChange={setCreatingTopic} />
      <CreateTableDialog open={creatingTable} onOpenChange={setCreatingTable} />
    </div>
  );
}
