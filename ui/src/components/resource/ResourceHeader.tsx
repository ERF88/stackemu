import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** The top of a resource page: breadcrumb, title with its status, and the page actions. */
export function ResourceHeader({
  breadcrumb,
  title,
  status,
  actions,
}: {
  breadcrumb: { label: string; to?: string; search?: Record<string, string> }[];
  title: string;
  status?: ReactNode;
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className="flex flex-col gap-2">
      <nav aria-label={t("common.breadcrumb")}>
        <ol className="flex flex-wrap items-center gap-1.5 text-text-muted text-xs">
          {breadcrumb.map((crumb, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a path can repeat a segment (a/a/), so the position is part of the key
            <li key={`${index}:${crumb.label}`} className="flex items-center gap-1.5">
              {index > 0 && <span aria-hidden>/</span>}
              {crumb.to ? (
                <Link to={crumb.to} search={crumb.search} className="hover:text-text hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page">{crumb.label}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-semibold text-lg">{title}</h1>
        {status}
        {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}
