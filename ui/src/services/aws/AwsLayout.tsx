import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { unwrap } from "../api";
import { resourcePath, ServiceLayout } from "../ServiceLayout";
import { awsKeys, useBuckets, useQueues, useTables, useTopics } from "./api";
import { CreateByNameDialog } from "./CreateByNameDialog";
import { CreateTableDialog } from "./dynamodb/CreateTableDialog";

type Creating = "s3" | "sqs" | "sns" | "dynamodb";

/** Each "+" is named after the dialog it opens. */
const CREATE_TITLES = {
  s3: "aws.s3.createBucket",
  sqs: "aws.sqs.createQueue",
  sns: "aws.sns.createTopic",
  dynamodb: "aws.dynamodb.createTable",
} as const;

/** The AWS console: every bucket, queue, topic and table in a list beside the page for the chosen one. */
export function AwsLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [creating, setCreating] = useState<Creating | null>(null);
  const buckets = useBuckets();
  const queues = useQueues();
  const topics = useTopics();
  const tables = useTables();

  const groups = (
    [
      { id: "s3", label: t("aws.groups.s3"), query: buckets, names: buckets.data?.map((b) => b.name) },
      { id: "sqs", label: t("aws.groups.sqs"), query: queues, names: queues.data?.map((q) => q.name) },
      {
        id: "sns",
        label: t("aws.groups.sns"),
        query: topics,
        names: topics.data?.map((topic) => topic.name),
      },
      {
        id: "dynamodb",
        label: t("aws.groups.dynamodb"),
        query: tables,
        names: tables.data?.map((x) => x.name),
      },
    ] as const
  ).map((group) => ({
    ...group,
    base: `/services/aws/${group.id}`,
    create: { label: t(CREATE_TITLES[group.id]), onClick: () => setCreating(group.id) },
  }));
  const opened = (id: Creating) => (name: string) =>
    navigate({ to: resourcePath(`/services/aws/${id}`, name) });
  const close = (open: boolean) => {
    if (!open) setCreating(null);
  };

  return (
    <ServiceLayout serviceId="aws" serviceName="AWS" groups={groups} filterLabel={t("aws.filter")}>
      <CreateByNameDialog
        open={creating === "s3"}
        onOpenChange={close}
        title={t(CREATE_TITLES.s3)}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/s3/buckets", { body: { name } }))}
        invalidate={awsKeys.buckets}
        onCreated={opened("s3")}
      />
      <CreateByNameDialog
        open={creating === "sqs"}
        onOpenChange={close}
        title={t(CREATE_TITLES.sqs)}
        hint={t("aws.sqs.queueNameHint")}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/sqs/queues", { body: { name } }))}
        invalidate={awsKeys.queues}
        onCreated={opened("sqs")}
      />
      <CreateByNameDialog
        open={creating === "sns"}
        onOpenChange={close}
        title={t(CREATE_TITLES.sns)}
        hint={t("aws.sns.topicNameHint")}
        create={(name) => unwrap(api.POST("/api/v1/services/aws/sns/topics", { body: { name } }))}
        invalidate={awsKeys.topics}
        onCreated={opened("sns")}
      />
      <CreateTableDialog open={creating === "dynamodb"} onOpenChange={close} onCreated={opened("dynamodb")} />
    </ServiceLayout>
  );
}
