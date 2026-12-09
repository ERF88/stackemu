import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const TYPES = ["String", "Number", "Binary"];
export type AttributeRow = { name: string; type: string; value: string };

/** The rows as the API's attribute map; blank rows are left out, a value without a name goes to the server to refuse. */
export const toAttributes = (rows: AttributeRow[]) =>
  Object.fromEntries(
    rows.filter((row) => row.name || row.value).map(({ name, ...attribute }) => [name, attribute]),
  );

/** Typed message attributes of an SQS send or an SNS publish, edited as rows. */
export function MessageAttributeRows({
  rows,
  onChange,
}: {
  rows: AttributeRow[];
  onChange: (rows: AttributeRow[]) => void;
}) {
  const { t } = useTranslation();
  const update = (index: number, change: Partial<AttributeRow>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  return (
    <>
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place and removed by index
        <div key={index} className="flex items-center gap-2">
          <Input
            aria-label={t("aws.message.attributeName")}
            placeholder={t("aws.message.attributeName")}
            value={row.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <select
            aria-label={t("aws.message.attributeType")}
            className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
            value={row.type}
            onChange={(event) => update(index, { type: event.target.value })}
          >
            {TYPES.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <Input
            aria-label={t("aws.message.attributeValue")}
            placeholder={t("aws.message.attributeValue")}
            value={row.value}
            onChange={(event) => update(index, { value: event.target.value })}
          />
          <Button
            variant="outline"
            size="sm"
            aria-label={t("aws.message.removeAttribute")}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            <X aria-hidden />
          </Button>
        </div>
      ))}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => onChange([...rows, { name: "", type: "String", value: "" }])}
      >
        <Plus aria-hidden />
        {t("aws.message.addAttribute")}
      </Button>
    </>
  );
}

/** The message group and deduplication ids that FIFO queues and topics take. */
export function FifoIdFields({
  groupId,
  deduplicationId,
  onGroupId,
  onDeduplicationId,
}: {
  groupId: string;
  deduplicationId: string;
  onGroupId: (groupId: string) => void;
  onDeduplicationId: (deduplicationId: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="group-id">{t("aws.message.groupId")}</Label>
        <Input
          id="group-id"
          autoComplete="off"
          value={groupId}
          onChange={(event) => onGroupId(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dedup-id">{t("aws.message.deduplicationId")}</Label>
        <Input
          id="dedup-id"
          autoComplete="off"
          value={deduplicationId}
          onChange={(event) => onDeduplicationId(event.target.value)}
        />
      </div>
    </div>
  );
}
