import { CircleCheck, CircleDashed, CircleX, LoaderCircle, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceStatus } from "@/api/types";
import { Badge } from "@/components/ui/badge";

const LOOK = {
  starting: { tone: "neutral", Icon: LoaderCircle },
  ready: { tone: "success", Icon: CircleCheck },
  degraded: { tone: "warning", Icon: TriangleAlert },
  failed: { tone: "danger", Icon: CircleX },
  stopped: { tone: "neutral", Icon: CircleDashed },
} as const;

/** A service status as icon and text; color is never the only signal. */
export function StatusBadge({ status }: { status: ServiceStatus }) {
  const { t } = useTranslation();
  const { tone, Icon } = LOOK[status];
  return (
    <Badge tone={tone} data-status={status}>
      <Icon aria-hidden className={status === "starting" ? "motion-safe:animate-spin" : undefined} />
      {t(`status.${status}`)}
    </Badge>
  );
}
