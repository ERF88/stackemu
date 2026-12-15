import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type BindingInfo, useQueues } from "../api";

/**
 * Bindings with their exchange, destination and routing key, and a button to remove each when `onRemove` is given.
 * The API names a destination the same way for a queue and for another exchange, so a name no queue answers to is
 * marked "exchange" once the queues are known.
 */
export function BindingsTable({
  bindings,
  onRemove,
}: {
  bindings: BindingInfo[];
  onRemove?: (binding: BindingInfo) => void;
}) {
  const { t } = useTranslation();
  const queues = useQueues();
  const queueNames = new Set(queues.data?.map((queue) => queue.name));

  if (bindings.length === 0) return <p className="text-text-muted text-sm">{t("rabbitmq.bindings.empty")}</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("rabbitmq.bindings.exchange")}</TableHead>
          <TableHead>{t("rabbitmq.bindings.queue")}</TableHead>
          <TableHead>{t("rabbitmq.bindings.routingKey")}</TableHead>
          {onRemove && (
            <TableHead className="w-10">
              <span className="sr-only">{t("rabbitmq.bindings.actions")}</span>
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {bindings.map((binding) => (
          <TableRow key={`${binding.exchange}\n${binding.queue}\n${binding.propertiesKey}`}>
            <TableCell>{binding.exchange}</TableCell>
            <TableCell>
              <span className="flex items-center gap-2">
                {binding.queue}
                {queues.data && !queueNames.has(binding.queue) && (
                  <Badge>{t("rabbitmq.bindings.exchangeDestination")}</Badge>
                )}
              </span>
            </TableCell>
            <TableCell className="font-mono">{binding.routingKey}</TableCell>
            {onRemove && (
              <TableCell>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("rabbitmq.bindings.remove", {
                    exchange: binding.exchange,
                    queue: binding.queue,
                    routingKey: binding.routingKey,
                  })}
                  onClick={() => onRemove(binding)}
                >
                  <X aria-hidden />
                </Button>
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
