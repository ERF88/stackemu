import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { resourcePath, ServiceLayout } from "../ServiceLayout";
import { useGroups, useTopics } from "./api";
import { CreateTopicDialog } from "./topics/CreateTopicDialog";

/** The Kafka console: every topic and consumer group in a list beside the page for the chosen one. */
export function KafkaLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const topics = useTopics();
  const groups = useGroups();

  return (
    <ServiceLayout
      serviceId="kafka"
      serviceName="Kafka"
      filterLabel={t("kafka.filter")}
      groups={[
        {
          id: "topics",
          label: t("kafka.groups.topics"),
          query: topics,
          names: topics.data?.map((topic) => topic.name),
          badges: Object.fromEntries(
            (topics.data ?? []).map((topic) => [
              topic.name,
              <span key={topic.name} className="text-text-muted text-xs tabular-nums">
                {t("kafka.partitionsBadge", { n: topic.partitions })}
              </span>,
            ]),
          ),
          create: { label: t("kafka.topic.createTopic"), onClick: () => setCreating(true) },
          base: "/services/kafka/topics",
        },
        {
          id: "groups",
          label: t("kafka.groups.groups"),
          query: groups,
          names: groups.data?.map((group) => group.group),
          base: "/services/kafka/groups",
        },
      ]}
    >
      <CreateTopicDialog
        open={creating}
        onOpenChange={setCreating}
        onCreated={(name) => navigate({ to: resourcePath("/services/kafka/topics", name) })}
      />
    </ServiceLayout>
  );
}
