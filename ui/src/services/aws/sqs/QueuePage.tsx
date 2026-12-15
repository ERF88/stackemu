import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { MutationError } from "@/components/feedback/MutationError";
import { MetricCard } from "@/components/resource/MetricCard";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toProblem, unwrap } from "../../api";
import { awsKeys, useQueue } from "../api";
import { MessageList } from "./MessageList";
import { QueueSettingsForm } from "./QueueSettingsForm";
import { SendMessageForm } from "./SendMessageForm";

type Message = components["schemas"]["Message"];
const PATH = "/api/v1/services/aws/sqs/queues/{name}";
/** What was typed in the maximum-messages box, as a whole number from 1 to 10. */
const clampMax = (text: string) => Math.min(10, Math.max(1, Math.trunc(Number(text)) || 1));

/** A queue: live counts, peeking and receiving messages, sending, settings, purge and delete. */
export function QueuePage({ queue }: { queue: string }) {
  // keyed so that moving to another queue never carries messages or drafts over
  return <QueueView key={queue} name={queue} />;
}

function QueueView({ name }: { name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const queue = useQueue(name);
  const [max, setMax] = useState("10");
  const [messages, setMessages] = useState<Message[]>([]);
  const refresh = () => queryClient.invalidateQueries({ queryKey: awsKeys.queue(name) });

  const receive = useMutation({
    mutationFn: (visibilityTimeout: number) =>
      unwrap(
        api.POST(`${PATH}/messages/receive`, {
          params: { path: { name } },
          body: { max: clampMax(max), visibilityTimeout },
        }),
      ),
    onSuccess: (received) => {
      setMessages(received);
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: ({ receiptHandle }: Message) =>
      unwrap(
        api.DELETE(`${PATH}/messages`, {
          params: { path: { name }, query: { receiptHandle } },
        }),
      ),
    onSuccess: (_, deleted) => {
      setMessages((all) => all.filter((m) => m !== deleted));
      return refresh();
    },
  });
  const purge = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST(`${PATH}/purge`, {
          params: { path: { name } },
          headers: { "Content-Type": "application/json" }, // the platform rejects a POST without it
        }),
      ),
    onSuccess: () => {
      setMessages([]);
      return refresh();
    },
  });
  const removeQueue = useMutation({
    mutationFn: () => unwrap(api.DELETE(PATH, { params: { path: { name } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/aws" });
      await queryClient.invalidateQueries({ queryKey: awsKeys.queues });
    },
  });

  if (queue.isError) return <ErrorState title={t("aws.sqs.loadFailed")} cause={toProblem(queue.error)} />;
  if (queue.isPending) return <Skeleton className="h-32" />;
  const { data } = queue;

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("aws.groups.sqs") }, { label: name }]}
        title={name}
        actions={
          <>
            <ConfirmDialog
              title={t("aws.sqs.purge")}
              description={
                <>
                  <p>{t("aws.sqs.purgeDescription", { name })}</p>
                  <MutationError mutation={purge} />
                </>
              }
              confirmLabel={t("aws.sqs.purge")}
              onConfirm={() => purge.mutateAsync()}
              trigger={<Button variant="outline">{t("aws.sqs.purge")}</Button>}
            />
            <ConfirmDialog
              title={t("aws.sqs.deleteQueue")}
              description={
                <>
                  <p>{t("aws.sqs.deleteQueueDescription", { name })}</p>
                  <MutationError mutation={removeQueue} />
                </>
              }
              confirmLabel={t("aws.sqs.deleteQueue")}
              typeToConfirm={name}
              onConfirm={() => removeQueue.mutateAsync()}
              trigger={<Button variant="danger">{t("aws.sqs.deleteQueue")}</Button>}
            />
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label={t("aws.sqs.messages")} value={data.messages} />
        <MetricCard label={t("aws.sqs.inFlight")} value={data.inFlight} />
        <MetricCard label={t("aws.sqs.delayed")} value={data.delayed} />
        {data.deadLetter && (
          <Link to="/services/aws/sqs/$queue" params={{ queue: data.deadLetter.queueName }}>
            <MetricCard
              label={t("aws.sqs.deadLetter")}
              value={data.deadLetter.queueName}
              hint={t("aws.sqs.deadLetterHint", { count: data.deadLetter.maxReceiveCount })}
            />
          </Link>
        )}
      </div>
      <Tabs defaultValue="messages">
        <TabsList>
          <TabsTrigger value="messages">{t("aws.sqs.tabMessages")}</TabsTrigger>
          <TabsTrigger value="send">{t("aws.sqs.tabSend")}</TabsTrigger>
          <TabsTrigger value="settings">{t("aws.sqs.tabSettings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="messages" className="flex flex-col gap-4">
          <div className="flex items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="max-messages">{t("aws.sqs.maxMessages")}</Label>
              <Input
                id="max-messages"
                type="number"
                min={1}
                max={10}
                className="w-24"
                value={max}
                onChange={(event) => setMax(event.target.value)}
                onBlur={() => setMax(String(clampMax(max)))}
              />
            </div>
            <Button variant="outline" disabled={receive.isPending} onClick={() => receive.mutate(0)}>
              {t("aws.sqs.peek")}
            </Button>
            <Button disabled={receive.isPending} onClick={() => receive.mutate(30)}>
              {t("aws.sqs.receive")}
            </Button>
          </div>
          {data.deadLetter && (
            <p className="text-text-muted text-xs">
              {t("aws.sqs.peekHint", {
                count: data.deadLetter.maxReceiveCount,
                queue: data.deadLetter.queueName,
              })}
            </p>
          )}
          <MutationError mutation={receive} />
          <MutationError mutation={remove} />
          <MessageList messages={messages} onDelete={(message) => remove.mutate(message)} />
        </TabsContent>
        <TabsContent value="send">
          <SendMessageForm queue={data} />
        </TabsContent>
        <TabsContent value="settings">
          <QueueSettingsForm queue={data} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
