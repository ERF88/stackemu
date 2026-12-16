import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MutationError } from "@/components/feedback/MutationError";
import { MetricCard } from "@/components/resource/MetricCard";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toProblem, unwrap } from "../../api";
import { type BindingInfo, DEFAULT_EXCHANGE, rabbitKeys, sameBinding, useExchange } from "../api";
import { PublishDialog } from "../PublishDialog";
import { AddBindingDialog } from "../queues/AddBindingDialog";
import { BindingsTable } from "../queues/BindingsTable";
import { useRateHistory } from "../useRateHistory";

/** An exchange: its publish-in rate and outgoing bindings; publish and delete. */
export function ExchangePage({ exchange }: { exchange: string }) {
  // keyed so that moving to another exchange never carries rates or drafts over
  return <ExchangeView key={exchange} name={exchange} />;
}

function ExchangeView({ name }: { name: string }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [binding, setBinding] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const exchange = useExchange(name);
  const rates = useRateHistory(exchange.data?.publishInRate, exchange.dataUpdatedAt);
  const isDefault = name === DEFAULT_EXCHANGE;
  // RabbitMQ reserves "amq." names, so StackEmu cannot delete them
  const deletable = !isDefault && !name.startsWith("amq.");
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/api/v1/services/rabbitmq/exchanges/{name}", { params: { path: { name } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/rabbitmq" });
      await queryClient.invalidateQueries({ queryKey: rabbitKeys.exchanges });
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

  if (exchange.isError)
    return <ErrorState title={t("rabbitmq.exchange.loadFailed")} cause={toProblem(exchange.error)} />;
  if (exchange.isPending) return <Skeleton className="h-32" />;
  const { data } = exchange;
  const title = isDefault ? t("rabbitmq.defaultExchange") : name;
  const rate = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("rabbitmq.groups.exchanges") }, { label: title }]}
        title={title}
        status={
          <>
            <Badge>{data.summary.type}</Badge>
            {data.summary.durable && <Badge>{t("rabbitmq.exchange.durable")}</Badge>}
          </>
        }
        actions={
          <>
            <Button variant="outline" onClick={() => setPublishing(true)}>
              {t("rabbitmq.exchange.publish")}
            </Button>
            {deletable && (
              <ConfirmDialog
                title={t("rabbitmq.exchange.delete")}
                description={
                  <>
                    <p>{t("rabbitmq.exchange.deleteDescription", { name })}</p>
                    <MutationError mutation={remove} />
                  </>
                }
                confirmLabel={t("rabbitmq.exchange.delete")}
                typeToConfirm={name}
                onConfirm={() => remove.mutateAsync()}
                trigger={<Button variant="danger">{t("rabbitmq.exchange.delete")}</Button>}
              />
            )}
          </>
        }
      />
      <PublishDialog exchange={name} open={publishing} onOpenChange={setPublishing} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard
          label={t("rabbitmq.exchange.publishInRate")}
          value={t("rabbitmq.exchange.rateValue", { value: rate.format(data.publishInRate) })}
          points={rates}
        />
      </div>
      {!isDefault && (
        <section aria-label={t("rabbitmq.exchange.bindings")} className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-medium text-sm">{t("rabbitmq.exchange.bindings")}</h2>
            <Button variant="outline" onClick={() => setBinding(true)}>
              {t("rabbitmq.bindings.add")}
            </Button>
          </div>
          <BindingsTable bindings={data.bindings} onRemove={(b) => unbind.mutate(b)} />
          {/* a failure stays only while its binding is listed; once gone, unmounting clears it */}
          {unbind.variables && data.bindings.some((b) => sameBinding(b, unbind.variables)) && (
            <MutationError mutation={unbind} />
          )}
          <AddBindingDialog fixed={{ exchange: name }} open={binding} onOpenChange={setBinding} />
        </section>
      )}
    </section>
  );
}
