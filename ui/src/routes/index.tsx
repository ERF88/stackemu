import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/")({ component: Overview });

function Overview() {
  const { t } = useTranslation();
  return <main className="p-6 text-lg font-semibold">{t("app.name")}</main>;
}
