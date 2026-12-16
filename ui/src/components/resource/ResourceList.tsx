import { Link, useMatchRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

type Group = {
  id: string;
  label: string;
  items: { id: string; label: string; to: string; badge?: ReactNode }[];
  /** The "+" beside the group's heading, named after what it creates. */
  create?: { label: string; onClick: () => void };
};

/** The resource tree beside a service page: a filter box and, per group, a heading with its count. */
export function ResourceList({
  groups,
  filterLabel,
  loading,
  error,
}: {
  groups: Group[];
  filterLabel: string;
  loading?: boolean;
  error?: ReactNode;
}) {
  const { t } = useTranslation();
  const matchRoute = useMatchRoute();
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-3">
      <Input
        type="search"
        aria-label={filterLabel}
        placeholder={filterLabel}
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
      />
      {error ? (
        <div role="alert" className="text-danger text-sm">
          {error}
        </div>
      ) : loading ? (
        <div role="status" className="flex flex-col gap-2" aria-busy="true" aria-label={t("common.loading")}>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8" />
          <Skeleton className="h-8" />
        </div>
      ) : (
        <nav aria-label={t("common.resources")} className="flex flex-col gap-4">
          {groups.map((group) => {
            const items = group.items.filter((item) => item.label.toLowerCase().includes(needle));
            return (
              <section key={group.id} className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <h2 className="font-medium text-text-muted text-xs uppercase">
                    {group.label}{" "}
                    <span className="ml-1 rounded bg-surface-muted px-1.5 py-0.5 tabular-nums">
                      {items.length}
                    </span>
                  </h2>
                  {group.create && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6"
                      aria-label={group.create.label}
                      onClick={group.create.onClick}
                    >
                      <Plus aria-hidden />
                    </Button>
                  )}
                </div>
                {group.items.length === 0 && (
                  <p className="px-2 text-text-muted text-xs">{t("common.empty")}</p>
                )}
                <ul className="flex flex-col">
                  {items.map((item) => {
                    const active = Boolean(matchRoute({ to: item.to }));
                    return (
                      <li key={item.id}>
                        <Link
                          to={item.to}
                          aria-current={active ? "page" : undefined}
                          className="flex h-(--row-height) items-center justify-between gap-2 rounded-md px-2 hover:bg-surface-muted aria-[current=page]:bg-surface-muted aria-[current=page]:font-medium"
                        >
                          <span className="truncate">{item.label}</span>
                          {item.badge}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </nav>
      )}
    </div>
  );
}
