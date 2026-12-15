import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { awsKeys, useQueues } from "../api";

/** Picks one of the queues and subscribes it to the topic. */
export function SubscribeQueueDialog({
  topic,
  open,
  onOpenChange,
}: {
  topic: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const queues = useQueues();
  const [queue, setQueue] = useState("");
  const subscribe = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/api/v1/services/aws/sns/topics/{name}/subscriptions", {
          params: { path: { name: topic } },
          body: { queue },
        }),
      ),
    onSuccess: async () => {
      // the topic list shows a subscription count too
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: awsKeys.subscriptions(topic) }),
        queryClient.invalidateQueries({ queryKey: awsKeys.topics, exact: true }),
      ]);
      change(false);
    },
  });
  const change = (next: boolean) => {
    if (!next) {
      setQueue("");
      subscribe.reset();
    }
    onOpenChange(next);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    subscribe.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent aria-describedby={undefined}>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("aws.sns.subscribeQueue")}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="subscribe-queue">{t("aws.sns.queue")}</Label>
            <select
              id="subscribe-queue"
              className="h-8 rounded-md border border-border bg-surface px-2 text-sm"
              value={queue}
              onChange={(event) => setQueue(event.target.value)}
            >
              <option value="">{t("aws.sns.chooseQueue")}</option>
              {queues.data?.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <MutationError mutation={subscribe} />
          <DialogFooter>
            <Button type="submit" disabled={!queue || subscribe.isPending}>
              {t("aws.sns.subscribe")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
