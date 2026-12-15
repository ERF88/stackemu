import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/feedback/EmptyState";

/** What the RabbitMQ console shows until a queue or exchange is picked from the list. */
export function ChooseResource() {
  const { t } = useTranslation();
  return <EmptyState title={t("rabbitmq.chooseTitle")} description={t("rabbitmq.chooseDescription")} />;
}
