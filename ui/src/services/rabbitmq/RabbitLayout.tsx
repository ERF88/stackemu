import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ServiceLayout } from "../ServiceLayout";
import { DEFAULT_EXCHANGE, exchangePath, queuePath, useExchanges, useQueues } from "./api";
import { CreateExchangeDialog } from "./exchanges/CreateExchangeDialog";
import { CreateQueueDialog } from "./queues/CreateQueueDialog";

/** The RabbitMQ console: every queue and exchange in a list beside the page for the chosen one. */
export function RabbitLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [creatingQueue, setCreatingQueue] = useState(false);
  const [creatingExchange, setCreatingExchange] = useState(false);
  const queues = useQueues();
  const exchanges = useExchanges();

  return (
    <ServiceLayout
      serviceId="rabbitmq"
      serviceName="RabbitMQ"
      filterLabel={t("rabbitmq.filter")}
      groups={[
        {
          id: "queues",
          label: t("rabbitmq.groups.queues"),
          query: queues,
          names: queues.data?.map((queue) => queue.name),
          badges: Object.fromEntries(
            (queues.data ?? []).map((queue) => [
              queue.name,
              <span key={queue.name} className="text-text-muted text-xs tabular-nums">
                {queue.ready}
              </span>,
            ]),
          ),
          create: { label: t("rabbitmq.queue.create"), onClick: () => setCreatingQueue(true) },
          base: "/services/rabbitmq/queues",
        },
        {
          id: "exchanges",
          label: t("rabbitmq.groups.exchanges"),
          query: exchanges,
          names: exchanges.data?.map((exchange) => exchange.name),
          labels: { [DEFAULT_EXCHANGE]: t("rabbitmq.defaultExchange") },
          badges: Object.fromEntries(
            (exchanges.data ?? []).map((exchange) => [
              exchange.name,
              <span key={exchange.name} className="text-text-muted text-xs">
                {exchange.type}
              </span>,
            ]),
          ),
          create: { label: t("rabbitmq.exchange.create"), onClick: () => setCreatingExchange(true) },
          base: "/services/rabbitmq/exchanges",
        },
      ]}
    >
      <CreateQueueDialog
        open={creatingQueue}
        onOpenChange={setCreatingQueue}
        onCreated={(name) => navigate({ to: queuePath(name) })}
      />
      <CreateExchangeDialog
        open={creatingExchange}
        onOpenChange={setCreatingExchange}
        onCreated={(name) => navigate({ to: exchangePath(name) })}
      />
    </ServiceLayout>
  );
}
