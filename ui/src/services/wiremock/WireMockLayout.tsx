import { Link, useNavigate } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ServiceLayout } from "../ServiceLayout";
import { EXPORT_URL, mockLabel, newMockPath, useMocks } from "./api";

/** The WireMock console: every mock in a list beside the page for the chosen one, with the journal and export in the header. */
export function WireMockLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mocks = useMocks();

  return (
    <ServiceLayout
      serviceId="wiremock"
      serviceName="WireMock"
      filterLabel={t("wiremock.filter")}
      header={
        <nav aria-label={t("wiremock.actions")} className="flex items-center justify-end gap-4 text-sm">
          <Link
            to="/services/wiremock"
            activeOptions={{ exact: true }}
            className="text-accent-text underline"
          >
            {t("wiremock.requests")}
          </Link>
          <a href={EXPORT_URL} download className="inline-flex items-center gap-1 text-accent-text underline">
            <Download aria-hidden="true" className="size-4" />
            {t("wiremock.export")}
          </a>
        </nav>
      }
      groups={[
        {
          id: "mocks",
          label: t("wiremock.groups.mocks", { count: mocks.data?.length ?? 0 }),
          query: mocks,
          names: mocks.data?.map((mock) => mock.id),
          labels: Object.fromEntries((mocks.data ?? []).map((mock) => [mock.id, mockLabel(mock)])),
          badges: Object.fromEntries(
            (mocks.data ?? []).map((mock) => [
              mock.id,
              <span key={mock.id} className="text-text-muted text-xs tabular-nums">
                {mock.status}
              </span>,
            ]),
          ),
          create: { label: t("wiremock.mock.create"), onClick: () => navigate(newMockPath()) },
          base: "/services/wiremock/mocks",
        },
      ]}
    />
  );
}
