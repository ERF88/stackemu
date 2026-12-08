import { CircleX } from "lucide-react";
import type { ReactNode } from "react";

/** A failure stated with its cause and, when there is one, the way out. */
export function ErrorState({
  title,
  cause,
  action,
}: {
  title: string;
  cause: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-danger/40 bg-danger-bg p-4 text-danger"
    >
      <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="flex min-w-0 flex-col gap-2">
        <p className="font-semibold">{title}</p>
        <div className="break-words text-text">{cause}</div>
        {action}
      </div>
    </div>
  );
}
