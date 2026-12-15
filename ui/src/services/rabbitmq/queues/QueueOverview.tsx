import { useTranslation } from "react-i18next";
import { MetricCard } from "@/components/resource/MetricCard";
import type { QueueDetails } from "../api";

/** Ready, unacknowledged and consumers as cards, the two rates with their recent values, then the queue's arguments. */
export function QueueOverview({
  queue,
  publishRates,
  deliverRates,
}: {
  queue: QueueDetails;
  publishRates: number[];
  deliverRates: number[];
}) {
  const { t, i18n } = useTranslation();
  const { ready, unacknowledged, consumers, publishRate, deliverRate } = queue.summary;
  const count = new Intl.NumberFormat(i18n.language);
  const rate = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const args = Object.entries(queue.arguments);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard label={t("rabbitmq.queue.ready")} value={count.format(ready)} />
        <MetricCard label={t("rabbitmq.queue.unacknowledged")} value={count.format(unacknowledged)} />
        <MetricCard label={t("rabbitmq.queue.consumers")} value={count.format(consumers)} />
        <MetricCard
          label={t("rabbitmq.queue.publishRate")}
          value={t("rabbitmq.queue.rateValue", { value: rate.format(publishRate) })}
          points={publishRates}
        />
        <MetricCard
          label={t("rabbitmq.queue.deliverRate")}
          value={t("rabbitmq.queue.rateValue", { value: rate.format(deliverRate) })}
          points={deliverRates}
        />
      </div>
      {args.length > 0 && (
        <section aria-label={t("rabbitmq.queue.arguments")} className="flex flex-col gap-2">
          <h2 className="font-medium text-sm">{t("rabbitmq.queue.arguments")}</h2>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
            {args.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="font-mono text-text-muted">{key}</dt>
                <dd className="font-mono">{typeof value === "string" ? value : JSON.stringify(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
