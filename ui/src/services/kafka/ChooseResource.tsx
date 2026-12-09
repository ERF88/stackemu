import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/feedback/EmptyState";

/** What the Kafka console shows until a topic or group is picked from the list. */
export function ChooseResource() {
  const { t } = useTranslation();
  return <EmptyState title={t("kafka.chooseTitle")} description={t("kafka.chooseDescription")} />;
}
