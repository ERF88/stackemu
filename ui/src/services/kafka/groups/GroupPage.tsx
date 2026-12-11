import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MetricCard } from "@/components/resource/MetricCard";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toProblem } from "../../api";
import { type GroupDetails, useGroup } from "../api";
import { ResetOffsetsDialog } from "./ResetOffsetsDialog";

type Offsets = GroupDetails["offsets"];

const stateTone = (state: string) =>
  state === "Stable" ? "success" : state.includes("Rebalance") ? "warning" : "neutral";

/** A consumer group: its state and lag, who is connected and where it stands on each topic; offsets can be reset. */
export function GroupPage({ group }: { group: string }) {
  // keyed so that moving to another group never carries a dialog's draft over
  return <GroupView key={group} name={group} />;
}

function GroupView({ name }: { name: string }) {
  const { t, i18n } = useTranslation();
  const group = useGroup(name);

  if (group.isError) return <ErrorState title={t("kafka.group.loadFailed")} cause={toProblem(group.error)} />;
  if (group.isPending) return <Skeleton className="h-32" />;
  const { data } = group;
  const lag = data.offsets.reduce((sum, offset) => sum + offset.lag, 0);
  const topics = new Map<string, Offsets>();
  for (const offset of data.offsets) topics.set(offset.topic, [...(topics.get(offset.topic) ?? []), offset]);
  const hasMembers = data.members.length > 0;

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("kafka.groups.groups") }, { label: name }]}
        title={name}
        status={
          <Badge tone={stateTone(data.state)}>
            {t(`kafka.group.states.${data.state}`, { defaultValue: data.state })}
          </Badge>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <MetricCard
          label={t("kafka.group.totalLag")}
          value={new Intl.NumberFormat(i18n.language).format(lag)}
        />
      </div>
      <h2 className="font-semibold text-base">{t("kafka.group.members")}</h2>
      {hasMembers ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("kafka.group.clientId")}</TableHead>
              <TableHead>{t("kafka.group.host")}</TableHead>
              <TableHead>{t("kafka.group.assignments")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.members.map((member) => (
              <TableRow key={member.memberId}>
                <TableCell>{member.clientId}</TableCell>
                <TableCell>{member.host}</TableCell>
                <TableCell className="font-mono text-xs">{member.assignments.join(", ")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-text-muted text-sm">{t("kafka.group.noMembers")}</p>
      )}
      <h2 className="font-semibold text-base">{t("kafka.group.offsets")}</h2>
      {hasMembers && (
        <p id="reset-blocked" className="text-text-muted text-sm">
          {t("kafka.group.resetBlocked")}
        </p>
      )}
      {topics.size === 0 && <p className="text-text-muted text-sm">{t("kafka.group.noOffsets")}</p>}
      {[...topics].map(([topic, offsets]) => (
        <TopicOffsets
          key={topic}
          group={name}
          topic={topic}
          offsets={offsets}
          blockedBy={hasMembers ? "reset-blocked" : undefined}
        />
      ))}
    </section>
  );
}

function TopicOffsets({
  group,
  topic,
  offsets,
  blockedBy,
}: {
  group: string;
  topic: string;
  offsets: Offsets;
  blockedBy?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <Link
          to="/services/kafka/topics/$topic"
          params={{ topic }}
          search={{ tab: undefined }}
          className="font-medium text-accent-text underline"
        >
          {topic}
        </Link>
        <div className="ml-auto">
          <ResetOffsetsDialog group={group} topic={topic} blockedBy={blockedBy} />
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("kafka.group.partition")}</TableHead>
            <TableHead>{t("kafka.group.committed")}</TableHead>
            <TableHead>{t("kafka.group.end")}</TableHead>
            <TableHead>{t("kafka.group.lag")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {offsets.map((offset) => (
            <TableRow key={offset.partition}>
              <TableCell>{offset.partition}</TableCell>
              <TableCell className="tabular-nums">{offset.committed}</TableCell>
              <TableCell className="tabular-nums">{offset.end}</TableCell>
              <TableCell
                className={offset.lag > 0 ? "font-semibold text-warning tabular-nums" : "tabular-nums"}
                data-lagging={offset.lag > 0 ? "true" : undefined}
              >
                {offset.lag}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
