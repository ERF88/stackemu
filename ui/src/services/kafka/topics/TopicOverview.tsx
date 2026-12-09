import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { MetricCard } from "@/components/resource/MetricCard";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { TopicDetails } from "../api";

// the group page is not a typed route yet
const groupPage = (group: string): string => `/services/kafka/groups/${group}`;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Message count, rate and total lag as cards, then the partitions with their offsets and leader. */
export function TopicOverview({ topic, rates }: { topic: TopicDetails; rates: number[] }) {
  const { t, i18n } = useTranslation();
  const messages = sum(topic.partitions.map((p) => p.endOffset - p.startOffset));
  const rate = rates.at(-1);
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 });

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard label={t("kafka.topic.messages")} value={number.format(messages)} />
        <MetricCard
          label={t("kafka.topic.rate")}
          value={rate === undefined ? "–" : t("kafka.topic.rateValue", { value: number.format(rate) })}
          hint={rate === undefined ? t("kafka.topic.rateUnknown") : undefined}
          points={rates}
        />
        <MetricCard
          label={t("kafka.topic.totalLag")}
          value={number.format(sum(topic.groups.map((g) => g.lag)))}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("kafka.topic.partition")}</TableHead>
            <TableHead>{t("kafka.topic.start")}</TableHead>
            <TableHead>{t("kafka.topic.end")}</TableHead>
            <TableHead>{t("kafka.topic.leader")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {topic.partitions.map((p) => (
            <TableRow key={p.partition}>
              <TableCell>{p.partition}</TableCell>
              <TableCell className="tabular-nums">{p.startOffset}</TableCell>
              <TableCell className="tabular-nums">{p.endOffset}</TableCell>
              <TableCell>{p.leader}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The consumer groups reading the topic with their lag, each linking to its page. */
export function TopicGroups({ topic }: { topic: TopicDetails }) {
  const { t } = useTranslation();
  if (topic.groups.length === 0)
    return <p className="text-text-muted text-sm">{t("kafka.topic.noGroups")}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("kafka.topic.group")}</TableHead>
          <TableHead>{t("kafka.topic.lag")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {topic.groups.map(({ group, lag }) => (
          <TableRow key={group}>
            <TableCell>
              <Link to={groupPage(group)} className="text-accent-text underline">
                {group}
              </Link>
            </TableCell>
            <TableCell className="tabular-nums">{lag}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
