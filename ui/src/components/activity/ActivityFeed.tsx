import { CircleX, Info, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Activity } from "@/api/types";
import { EmptyState } from "@/components/feedback/EmptyState";

const LEVEL = {
  INFO: { Icon: Info, className: "text-text-muted", label: "activity.levelInfo" },
  WARN: { Icon: TriangleAlert, className: "text-warning", label: "activity.levelWarn" },
  ERROR: { Icon: CircleX, className: "text-danger", label: "activity.levelError" },
} as const;

/** What happened, newest first, in the reader's language. */
export function ActivityFeed({ items }: { items: Activity[] }) {
  const { t, i18n } = useTranslation();
  if (items.length === 0) return <EmptyState title={t("activity.empty")} />;
  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: "medium" });
  return (
    <ol className="flex flex-col">
      {items.map((item) => {
        const { Icon, className, label } = LEVEL[item.level];
        return (
          <li
            key={`${item.at}-${item.messageKey}-${JSON.stringify(item.args)}`}
            className="flex min-h-(--row-height) items-start gap-2 py-1.5"
          >
            <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${className}`} />
            <span className="sr-only">{t(label)}:</span>
            <span className="min-w-0 flex-1">{t(item.messageKey, item.args)}</span>
            <time dateTime={item.at} className="shrink-0 font-mono text-text-muted text-xs">
              {time.format(new Date(item.at))}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
