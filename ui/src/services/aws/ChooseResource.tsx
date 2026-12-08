import { useTranslation } from "react-i18next";
import { EmptyState } from "@/components/feedback/EmptyState";

/** What the AWS console shows until a resource is picked from the list. */
export function ChooseResource() {
  const { t } = useTranslation();
  return <EmptyState title={t("aws.chooseTitle")} description={t("aws.chooseDescription")} />;
}
