import { useTranslation } from "react-i18next";
import type { components } from "@/api/schema";
import { PayloadViewer } from "@/components/payload/PayloadViewer";
import { Button } from "@/components/ui/button";

type Message = components["schemas"]["Message"];

/** Received messages: id, body, attributes and a delete button for each. */
export function MessageList({
  messages,
  onDelete,
}: {
  messages: Message[];
  onDelete: (message: Message) => void;
}) {
  const { t } = useTranslation();
  if (messages.length === 0) return <p className="text-text-muted text-sm">{t("aws.sqs.noMessages")}</p>;
  return (
    <ul className="flex flex-col gap-3">
      {messages.map((message) => {
        const attributes = [
          ...Object.entries(message.attributes),
          ...Object.entries(message.messageAttributes).map(([name, { type, value }]) => [
            name,
            `${value} (${type})`,
          ]),
        ];
        return (
          <li key={message.messageId} className="flex flex-col gap-2 rounded-lg border p-3">
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs">{message.messageId}</span>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                aria-label={t("aws.sqs.deleteNamed", { id: message.messageId })}
                onClick={() => onDelete(message)}
              >
                {t("aws.sqs.delete")}
              </Button>
            </div>
            <PayloadViewer value={message.body} language="json" />
            {attributes.length > 0 && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-xs">
                {attributes.map(([name, value]) => (
                  <div key={name} className="contents">
                    <dt className="text-text-muted">{name}</dt>
                    <dd className="break-all">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        );
      })}
    </ul>
  );
}
