import { Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ConnectionInfo } from "@/api/types";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/lib/use-copy";
import { type ConnectionFormat, formatConnections } from "./format-connections";

const FORMATS: { format: ConnectionFormat; label: string }[] = [
  { format: "env", label: ".env" },
  { format: "properties", label: "application.properties" },
  { format: "yaml", label: "application.yml" },
];

export type ConnectionGroup = { title: string; connections: ConnectionInfo[] };

/**
 * What an application needs to connect, one value per row under the service it belongs to, each copyable,
 * and the whole set in three formats.
 */
export function ConnectionBlock({ groups }: { groups: ConnectionGroup[] }) {
  const { t } = useTranslation();
  const { copy, message } = useCopy();
  const all = groups.flatMap((group) => group.connections);

  return (
    <section aria-label={t("connection.title")} className="flex flex-col gap-2">
      <div className="divide-y divide-border rounded-md border border-border">
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="bg-surface-muted px-3 py-1.5 font-medium text-xs">{group.title}</h3>
            <dl className="divide-y divide-border border-border border-t">
              {group.connections.map((item) => (
                <div
                  key={item.key}
                  className="flex min-h-(--row-height) flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:gap-3 sm:py-0"
                >
                  <dt className="shrink-0 text-text-muted sm:w-40">{item.label}</dt>
                  <dd className="flex w-full min-w-0 flex-1 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate font-mono text-xs">{item.value}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("connection.copyValue", { label: `${group.title} ${item.label}` })}
                      onClick={() => copy(item.value)}
                    >
                      <Copy aria-hidden />
                    </Button>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {FORMATS.map(({ format, label }) => (
          <Button
            key={format}
            variant="outline"
            size="sm"
            onClick={() => copy(formatConnections(all, format))}
          >
            {t("connection.copyAs", { format: label })}
          </Button>
        ))}
        <p role="status" aria-live="polite" className="text-text-muted text-xs">
          {message}
        </p>
      </div>
    </section>
  );
}
