import type { ReactNode } from "react";

/** Says why a place is empty and what to do about it. */
export function EmptyState({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-border border-dashed p-6">
      <p className="font-semibold text-base">{title}</p>
      {description && <div className="max-w-prose text-text-muted">{description}</div>}
      {children}
      {action}
    </div>
  );
}
