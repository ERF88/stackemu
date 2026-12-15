import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toProblem, unwrap } from "../../api";
import { MutationError } from "../../aws/MutationError";
import { type BindingInfo, type QueueDetails, rabbitKeys, useQueue } from "../api";
import { AddBindingDialog } from "./AddBindingDialog";
import { BindingsTable } from "./BindingsTable";
import { QueueOverview } from "./QueueOverview";

export const QUEUE_TABS = ["overview", "bindings"] as const;
export type QueueTab = (typeof QUEUE_TABS)[number];

const RATE_POINTS = 30;

/** The last 30 publish and deliver rates, one more each time the queue is read again. */
function useRates(queue: QueueDetails | undefined, readAt: number) {
  const lastRead = useRef(0);
  const [rates, setRates] = useState<{ publish: number[]; deliver: number[] }>({ publish: [], deliver: [] });
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new reading is told by its time, not by the data's identity
  useEffect(() => {
    if (!queue || readAt === lastRead.current) return;
    lastRead.current = readAt;
    const { publishRate, deliverRate } = queue.summary;
    setRates(({ publish, deliver }) => ({
      publish: [...publish, publishRate].slice(-RATE_POINTS),
      deliver: [...deliver, deliverRate].slice(-RATE_POINTS),
    }));
  }, [readAt]);
  return rates;
}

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
  const queue = useQueue(name);
  const rates = useRates(queue.data, queue.dataUpdatedAt);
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
            <ConfirmDialog
              title={t("rabbitmq.queue.purgeTitle")}
              description={
                <>
                  <p>{t("rabbitmq.queue.purgeDescription", { n: data.summary.ready })}</p>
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
      <Tabs value={tab} onValueChange={(next) => onTabChange(next as QueueTab)}>
        <TabsList>
          <TabsTrigger value="overview">{t("rabbitmq.queue.tabOverview")}</TabsTrigger>
          <TabsTrigger value="bindings">{t("rabbitmq.queue.tabBindings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <QueueOverview queue={data} publishRates={rates.publish} deliverRates={rates.deliver} />
        </TabsContent>
        <TabsContent value="bindings" className="flex flex-col gap-3">
          <div>
            <Button variant="outline" onClick={() => setBinding(true)}>
              {t("rabbitmq.bindings.add")}
            </Button>
          </div>
          <BindingsTable bindings={data.bindings} onRemove={(b) => unbind.mutate(b)} />
          <MutationError mutation={unbind} />
          <AddBindingDialog fixed={{ queue: name }} open={binding} onOpenChange={setBinding} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
