import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MutationError } from "@/components/feedback/MutationError";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toProblem, unwrap } from "../../api";
import { kafkaKeys, type TopicDetails, useTopic } from "../api";
import { MessagesTab } from "./MessagesTab";
import { ProduceDialog } from "./ProduceDialog";
import { TopicConfigForm } from "./TopicConfigForm";
import { TopicGroups, TopicOverview } from "./TopicOverview";

export const TOPIC_TABS = ["overview", "messages", "groups", "config"] as const;
export type TopicTab = (typeof TOPIC_TABS)[number];

const RATE_POINTS = 30;
const sumEnds = (topic: TopicDetails) => topic.partitions.reduce((sum, p) => sum + p.endOffset, 0);

/**
 * Messages per second from the change in summed end offsets between refetches; the last 30 values are kept. A drop in
 * the ends means the topic was recreated: that reading starts over instead of plotting a rate.
 */
function useRates(topic: TopicDetails | undefined, readAt: number) {
  const previous = useRef<{ end: number; at: number }>(undefined);
  const [rates, setRates] = useState<number[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new reading is told by its time, not by the data's identity
  useEffect(() => {
    if (!topic) return;
    const reading = { end: sumEnds(topic), at: readAt };
    const before = previous.current;
    if (before && reading.at > before.at && reading.end >= before.end) {
      const rate = (reading.end - before.end) / ((reading.at - before.at) / 1000);
      setRates((all) => [...all, rate].slice(-RATE_POINTS));
    }
    previous.current = reading;
  }, [readAt]);
  return rates;
}

/** A topic: counts, rate and partitions, its messages, consumer groups and config; produce and delete. */
export function TopicPage({
  topic,
  tab,
  onTabChange,
}: {
  topic: string;
  tab: TopicTab;
  onTabChange: (tab: TopicTab) => void;
}) {
  // keyed so that moving to another topic never carries rates or drafts over
  return <TopicView key={topic} name={topic} tab={tab} onTabChange={onTabChange} />;
}

function TopicView({
  name,
  tab,
  onTabChange,
}: {
  name: string;
  tab: TopicTab;
  onTabChange: (tab: TopicTab) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [producing, setProducing] = useState(false);
  const topic = useTopic(name);
  const rates = useRates(topic.data, topic.dataUpdatedAt);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/api/v1/services/kafka/topics/{name}", { params: { path: { name } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/kafka" });
      await queryClient.invalidateQueries({ queryKey: kafkaKeys.topics });
    },
  });

  if (topic.isError) return <ErrorState title={t("kafka.topic.loadFailed")} cause={toProblem(topic.error)} />;
  if (topic.isPending) return <Skeleton className="h-32" />;
  const { data } = topic;

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("kafka.groups.topics") }, { label: name }]}
        title={name}
        status={<Badge>{t("kafka.topic.partitions", { count: data.partitions.length })}</Badge>}
        actions={
          <>
            <Button variant="outline" onClick={() => setProducing(true)}>
              {t("kafka.topic.produce")}
            </Button>
            <ConfirmDialog
              title={t("kafka.topic.deleteTopic")}
              description={
                <>
                  <p>{t("kafka.topic.deleteDescription", { name })}</p>
                  <MutationError mutation={remove} />
                </>
              }
              confirmLabel={t("kafka.topic.deleteTopic")}
              typeToConfirm={name}
              onConfirm={() => remove.mutateAsync()}
              trigger={<Button variant="danger">{t("kafka.topic.deleteTopic")}</Button>}
            />
          </>
        }
      />
      <ProduceDialog topic={data} open={producing} onOpenChange={setProducing} />
      <Tabs value={tab} onValueChange={(next) => onTabChange(next as TopicTab)}>
        <TabsList>
          <TabsTrigger value="overview">{t("kafka.topic.tabOverview")}</TabsTrigger>
          <TabsTrigger value="messages">{t("kafka.topic.tabMessages")}</TabsTrigger>
          <TabsTrigger value="groups">{t("kafka.topic.tabGroups")}</TabsTrigger>
          <TabsTrigger value="config">{t("kafka.topic.tabConfig")}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <TopicOverview topic={data} rates={rates} />
        </TabsContent>
        <TabsContent value="messages">
          <MessagesTab topic={name} />
        </TabsContent>
        <TabsContent value="groups">
          <TopicGroups topic={data} />
        </TabsContent>
        <TabsContent value="config">
          <TopicConfigForm topic={data} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
