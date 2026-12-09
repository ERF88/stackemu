import { useTranslation } from "react-i18next";
import { PayloadViewer } from "@/components/payload/PayloadViewer";
import { formatPayload } from "@/components/payload/payload-format";
import { Badge } from "@/components/ui/badge";
import type { KafkaMessage } from "./useTopicStream";

type Content = NonNullable<KafkaMessage["value"]>;

/** The text of a message part: one line for a table cell, with the markers for binary and null. */
export function ContentText({ content, empty }: { content: Content | null; empty: "null" | "tombstone" }) {
  const { t } = useTranslation();
  if (!content) return <em className="text-text-muted">{t(`kafka.messages.${empty}`)}</em>;
  return (
    <>
      {content.base64 && <span className="mr-1 text-text-muted">{t("kafka.messages.binary")}</span>}
      {content.text}
    </>
  );
}

/** An expanded message: its value, pretty-printed when it is JSON, and its headers. */
export function MessageDetail({ message }: { message: KafkaMessage }) {
  const { t } = useTranslation();
  const { value } = message;
  const json = value && !value.base64 && formatPayload(value.text, "json").ok;
  return (
    <div className="flex flex-col gap-3">
      {value?.base64 && <Badge className="self-start">{t("kafka.messages.binary")}</Badge>}
      {value ? (
        <PayloadViewer value={value.text} language={json ? "json" : "text"} />
      ) : (
        <p className="text-text-muted">{t("kafka.messages.tombstoneHint")}</p>
      )}
      <h4 className="font-medium">{t("kafka.messages.headers")}</h4>
      {message.headers.length === 0 ? (
        <p className="text-text-muted">{t("kafka.messages.noHeaders")}</p>
      ) : (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 font-mono text-xs">
          {message.headers.map((header, index) => (
            // a record may repeat a header key, so the position tells them apart
            // biome-ignore lint/suspicious/noArrayIndexKey: headers have no id and never reorder
            <div key={index} className="contents">
              <dt className="text-text-muted">{header.key}</dt>
              <dd className="break-all">
                <ContentText content={header.value} empty="null" />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
