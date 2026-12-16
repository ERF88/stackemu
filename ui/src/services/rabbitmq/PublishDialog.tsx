import { useMutation } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../api";
import { DEFAULT_EXCHANGE } from "./api";

type HeaderRow = { key: string; value: string };

/** The text properties, in the order they are shown; each is sent only when filled in. */
const TEXT_PROPERTIES = ["contentType", "correlationId", "messageId", "replyTo", "type", "appId"] as const;
type Text = (typeof TEXT_PROPERTIES)[number];
type Properties = Record<Text | "expiration" | "priority", string> & { persistent: boolean };
const NO_PROPERTIES: Properties = {
  contentType: "",
  correlationId: "",
  messageId: "",
  replyTo: "",
  type: "",
  appId: "",
  expiration: "",
  priority: "",
  persistent: false,
};

/** Publishes one message to an exchange: routing key, payload, headers and properties. The form stays after a send. */
export function PublishDialog({
  exchange,
  routingKey: initialKey = "",
  open,
  onOpenChange,
}: {
  exchange: string;
  routingKey?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [routingKey, setRoutingKey] = useState(initialKey);
  const [payload, setPayload] = useState("");
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [properties, setProperties] = useState(NO_PROPERTIES);
  const publish = useMutation({
    mutationFn: () => {
      // blank rows and fields are left out: the API refuses a header with no value
      const set = Object.fromEntries(
        [...TEXT_PROPERTIES, "expiration" as const]
          .filter((key) => properties[key])
          .map((key) => [key, properties[key]]),
      );
      return unwrap(
        api.POST("/api/v1/services/rabbitmq/exchanges/{name}/publish", {
          params: { path: { name: exchange } },
          body: {
            routingKey,
            payload,
            headers: Object.fromEntries(
              headers
                .filter((header) => header.key.trim())
                .map((header) => [header.key.trim(), header.value]),
            ),
            properties: {
              ...set,
              ...(properties.persistent && { persistent: true }),
              ...(properties.priority !== "" && { priority: Number(properties.priority) }),
            },
          },
        }),
      );
    },
  });

  // an edit makes the last answer stale, so it goes
  const stale = () => {
    if (!publish.isPending) publish.reset();
  };
  const updateHeaders = (next: HeaderRow[]) => {
    stale();
    setHeaders(next);
  };
  const updateHeader = (index: number, change: Partial<HeaderRow>) =>
    updateHeaders(headers.map((header, i) => (i === index ? { ...header, ...change } : header)));
  const updateProperty = (change: Partial<Properties>) => {
    stale();
    setProperties({ ...properties, ...change });
  };
  // closing drops the draft and any answer so the next open starts clean
  const change = (next: boolean) => {
    if (!next) {
      setRoutingKey(initialKey);
      setPayload("");
      setHeaders([]);
      setProperties(NO_PROPERTIES);
      publish.reset();
    }
    onOpenChange(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    publish.mutate();
  };
  const keys = headers.map((header) => header.key.trim()).filter(Boolean);
  const repeated = new Set(keys.filter((key, i) => keys.indexOf(key) !== i));
  const badExpiration = properties.expiration !== "" && !(Number(properties.expiration) >= 0);
  const badPriority =
    properties.priority !== "" &&
    !(
      Number.isInteger(Number(properties.priority)) &&
      Number(properties.priority) >= 0 &&
      Number(properties.priority) <= 255
    );

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined} className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              {t("rabbitmq.publish.title", {
                name: exchange === DEFAULT_EXCHANGE ? t("rabbitmq.defaultExchange") : exchange,
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-key`}>{t("rabbitmq.publish.routingKey")}</Label>
            <Input
              id={`${id}-key`}
              autoComplete="off"
              value={routingKey}
              onChange={(event) => {
                stale();
                setRoutingKey(event.target.value);
              }}
            />
          </div>
          <PayloadEditor
            value={payload}
            onChange={(next) => {
              stale();
              setPayload(next);
            }}
            language={/^\s*[[{]/.test(payload) ? "json" : "text"}
            label={t("rabbitmq.publish.payload")}
          />
          {headers.map((header, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rows are edited in place and removed by index
            <div key={index} className="flex items-center gap-2">
              <Input
                aria-label={t("rabbitmq.publish.headerKeyAt", { n: index + 1 })}
                placeholder={t("rabbitmq.publish.headerKey")}
                value={header.key}
                onChange={(event) => updateHeader(index, { key: event.target.value })}
                aria-invalid={repeated.has(header.key.trim())}
              />
              <Input
                aria-label={t("rabbitmq.publish.headerValueAt", { n: index + 1 })}
                placeholder={t("rabbitmq.publish.headerValue")}
                value={header.value}
                onChange={(event) => updateHeader(index, { value: event.target.value })}
              />
              <Button
                variant="outline"
                size="sm"
                aria-label={t("rabbitmq.publish.removeHeader", { n: index + 1 })}
                onClick={() => updateHeaders(headers.filter((_, i) => i !== index))}
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          {repeated.size > 0 && (
            <p className="text-danger text-sm">{t("rabbitmq.publish.duplicateHeader")}</p>
          )}
          <Button
            variant="outline"
            className="self-start"
            onClick={() => updateHeaders([...headers, { key: "", value: "" }])}
          >
            <Plus aria-hidden />
            {t("rabbitmq.publish.addHeader")}
          </Button>
          <details className="rounded-md border border-border p-3">
            <summary className="cursor-pointer font-medium text-sm">
              {t("rabbitmq.publish.properties")}
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {TEXT_PROPERTIES.map((key) => (
                <div key={key} className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-${key}`}>{t(`rabbitmq.publish.${key}`)}</Label>
                  <Input
                    id={`${id}-${key}`}
                    autoComplete="off"
                    value={properties[key]}
                    onChange={(event) => updateProperty({ [key]: event.target.value })}
                  />
                </div>
              ))}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-expiration`}>{t("rabbitmq.publish.expiration")}</Label>
                <Input
                  id={`${id}-expiration`}
                  type="number"
                  min={0}
                  value={properties.expiration}
                  onChange={(event) => updateProperty({ expiration: event.target.value })}
                  aria-invalid={badExpiration}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-priority`}>{t("rabbitmq.publish.priority")}</Label>
                <Input
                  id={`${id}-priority`}
                  type="number"
                  min={0}
                  max={255}
                  value={properties.priority}
                  onChange={(event) => updateProperty({ priority: event.target.value })}
                  aria-invalid={badPriority}
                />
              </div>
              <Label htmlFor={`${id}-persistent`} className="flex items-center gap-2">
                <input
                  id={`${id}-persistent`}
                  type="checkbox"
                  checked={properties.persistent}
                  onChange={(event) => updateProperty({ persistent: event.target.checked })}
                />
                {t("rabbitmq.publish.persistent")}
              </Label>
            </div>
          </details>
          <MutationError mutation={publish} />
          {publish.isSuccess && (
            <p
              role="status"
              className={publish.data.routed ? "text-sm text-success" : "text-sm text-warning"}
            >
              {t(publish.data.routed ? "rabbitmq.publish.routed" : "rabbitmq.publish.notRouted")}
            </p>
          )}
          <DialogFooter>
            <Button
              type="submit"
              disabled={badPriority || badExpiration || repeated.size > 0 || publish.isPending}
            >
              {t("rabbitmq.publish.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
