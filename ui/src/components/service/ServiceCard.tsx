import { useTranslation } from "react-i18next";
import type { ServiceView } from "@/api/types";
import { brandColor } from "@/brand/services";
import { StatusBadge } from "@/components/status/StatusBadge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { serviceColor } from "@/lib/utils";

/** One service on the overview: name, status, image, and why it failed when it did. */
export function ServiceCard({ service }: { service: ServiceView }) {
  const { t } = useTranslation();
  const titleId = `service-${service.id}`;
  return (
    <Card
      aria-labelledby={titleId}
      role="article"
      className="min-w-0 border-l-4 border-l-service"
      style={serviceColor(brandColor(service.id) ?? service.color)}
    >
      <CardHeader>
        <h3 id={titleId} className="font-semibold text-base">
          {service.displayName}
        </h3>
        <span className="ml-auto">
          <StatusBadge status={service.status} />
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="min-w-0 text-xs">
          <p className="text-text-muted">{t("service.image")}</p>
          <p className="truncate font-mono text-text" title={service.image}>
            {service.image.split("@")[0]}
          </p>
        </div>
        {service.failure && <p className="text-danger text-sm">{service.failure.detail}</p>}
      </CardContent>
    </Card>
  );
}
