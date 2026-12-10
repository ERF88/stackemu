import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { unwrap } from "../api";
import { ServiceLayout } from "../ServiceLayout";
import { awsKeys, useBuckets, useQueues, useTables, useTopics } from "./api";
import { CreateByNameDialog } from "./CreateByNameDialog";
import { CreateTableDialog } from "./dynamodb/CreateTableDialog";

type Creating = "s3" | "sqs" | "sns" | "dynamodb";

/** The AWS console: every bucket, queue, topic and table in a list beside the page for the chosen one. */
export function AwsLayout() {
  const { t } = useTranslation();
  const [creating, setCreating] = useState<Creating | null>(null);
  const buckets = useBuckets();
  const queues = useQueues();
  const topics = useTopics();
  const tables = useTables();

  const groups = [
    { id: "s3", label: t("aws.groups.s3"), query: buckets, names: buckets.data?.map((b) => b.name) },
    { id: "sqs", label: t("aws.groups.sqs"), query: queues, names: queues.data?.map((q) => q.name) },
    { id: "sns", label: t("aws.groups.sns"), query: topics, names: topics.data?.map((topic) => topic.name) },
    {
      id: "dynamodb",
      label: t("aws.groups.dynamodb"),
      query: tables,
      names: tables.data?.map((table) => table.name),
    },
  ].map((group) => ({
    ...group,
    base: `/services/aws/${group.id}`,
    onCreate: () => setCreating(group.id as Creating),
  }));
  const close = (open: boolean) => {
    if (!open) setCreating(null);
  };

  return (
    <ServiceLayout serviceId="aws" serviceName="AWS" groups={groups} filterLabel={t("aws.filter")}>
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
    </ServiceLayout>
  );
}
