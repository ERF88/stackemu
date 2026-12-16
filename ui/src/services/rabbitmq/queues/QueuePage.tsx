import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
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
import { type BindingInfo, DEFAULT_EXCHANGE, rabbitKeys, sameBinding, useQueue } from "../api";
import { PublishDialog } from "../PublishDialog";
import { useRateHistory } from "../useRateHistory";
import { AddBindingDialog } from "./AddBindingDialog";
import { BindingsTable } from "./BindingsTable";
import { MessagesTab } from "./MessagesTab";
import { QueueOverview } from "./QueueOverview";

export const QUEUE_TABS = ["overview", "messages", "bindings"] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

/** A queue: counts and rates, its bindings; purge and delete. */
export function QueuePage({
  queue,
  tab,
  onTabChange,
}: {
  queue: string;
  tab: QueueTab;
  onTabChange: (tab: QueueTab) => void;
}) {
  // keyed so that moving to another queue never carries rates or drafts over
  return <QueueView key={queue} name={queue} tab={tab} onTabChange={onTabChange} />;
}

function QueueView({
  name,
  tab,
  onTabChange,
}: {
  name: string;
  tab: QueueTab;
  onTabChange: (tab: QueueTab) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [binding, setBinding] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const queue = useQueue(name);
  const publishRates = useRateHistory(queue.data?.summary.publishRate, queue.dataUpdatedAt);
  const deliverRates = useRateHistory(queue.data?.summary.deliverRate, queue.dataUpdatedAt);
  const path = { params: { path: { name } } };
  const purge = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/services/rabbitmq/queues/{name}/messages", path)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rabbitKeys.queues }),
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/api/v1/services/rabbitmq/queues/{name}", path)),
    onSuccess: async () => {
      await navigate({ to: "/services/rabbitmq" });
      await queryClient.invalidateQueries({ queryKey: rabbitKeys.queues });
    },
  });
  const unbind = useMutation({
    mutationFn: ({ exchange, queue, propertiesKey }: BindingInfo) =>
      unwrap(
        api.DELETE("/api/v1/services/rabbitmq/bindings", {
          params: { query: { exchange, queue, propertiesKey } },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: rabbitKeys.queues }),
        queryClient.invalidateQueries({ queryKey: rabbitKeys.exchanges }),
      ]),
  });

  if (queue.isError)
    return <ErrorState title={t("rabbitmq.queue.loadFailed")} cause={toProblem(queue.error)} />;
  if (queue.isPending) return <Skeleton className="h-32" />;
  const { data } = queue;

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("rabbitmq.groups.queues") }, { label: name }]}
        title={name}
        status={
          <>
            <Badge>{data.summary.type}</Badge>
            {data.summary.durable && <Badge>{t("rabbitmq.queue.durable")}</Badge>}
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setPublishing(true)}>
              {t("rabbitmq.queue.publish")}
            </Button>
            <ConfirmDialog
              title={t("rabbitmq.queue.purgeTitle")}
              description={
                <>
                  <p>{t("rabbitmq.queue.purgeDescription", { count: data.summary.ready })}</p>
                  <MutationError mutation={purge} />
                </>
              }
              confirmLabel={t("rabbitmq.queue.purgeTitle")}
              onConfirm={() => purge.mutateAsync()}
              trigger={<Button variant="outline">{t("rabbitmq.queue.purge")}</Button>}
            />
            <ConfirmDialog
              title={t("rabbitmq.queue.delete")}
              description={
                <>
                  <p>{t("rabbitmq.queue.deleteDescription", { name })}</p>
                  <MutationError mutation={remove} />
                </>
              }
              confirmLabel={t("rabbitmq.queue.delete")}
              typeToConfirm={name}
              onConfirm={() => remove.mutateAsync()}
              trigger={<Button variant="danger">{t("rabbitmq.queue.delete")}</Button>}
            />
          </>
        }
      />
      <PublishDialog
        exchange={DEFAULT_EXCHANGE}
        routingKey={name}
        open={publishing}
        onOpenChange={setPublishing}
      />
      <Tabs value={tab} onValueChange={(next) => onTabChange(next as QueueTab)}>
        <TabsList>
          <TabsTrigger value="overview">{t("rabbitmq.queue.tabOverview")}</TabsTrigger>
          <TabsTrigger value="messages">{t("rabbitmq.queue.tabMessages")}</TabsTrigger>
          <TabsTrigger value="bindings">{t("rabbitmq.queue.tabBindings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <QueueOverview queue={data} publishRates={publishRates} deliverRates={deliverRates} />
        </TabsContent>
        <TabsContent value="messages">
          <MessagesTab queue={name} />
        </TabsContent>
        <TabsContent value="bindings" className="flex flex-col gap-3">
          <div>
            <Button variant="outline" onClick={() => setBinding(true)}>
              {t("rabbitmq.bindings.add")}
            </Button>
          </div>
          <BindingsTable bindings={data.bindings} onRemove={(b) => unbind.mutate(b)} />
          {/* a failure stays only while its binding is listed; once gone, unmounting clears it */}
          {unbind.variables && data.bindings.some((b) => sameBinding(b, unbind.variables)) && (
            <MutationError mutation={unbind} />
          )}
          <AddBindingDialog fixed={{ queue: name }} open={binding} onOpenChange={setBinding} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
