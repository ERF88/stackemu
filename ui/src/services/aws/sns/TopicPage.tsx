import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { awsKeys, type Subscription, toProblem, unwrap, useSubscriptions, useTopics } from "../api";
import { PublishForm } from "./PublishForm";
import { SubscribeQueueDialog } from "./SubscribeQueueDialog";

/** A mutation's failure; it clears itself when the dialog showing it closes, so an error never outlives its dialog. */
function MutationError({ mutation }: { mutation: { isError: boolean; error: unknown; reset: () => void } }) {
  const { reset } = mutation;
  useEffect(() => reset, [reset]);
  return (
    mutation.isError && (
      <p role="alert" className="mt-2 text-danger">
        {toProblem(mutation.error)}
      </p>
    )
  );
}

function SubscriptionRow({ topic, subscription }: { topic: string; subscription: Subscription }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const unsubscribe = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/services/aws/sns/subscriptions", {
          params: { query: { arn: subscription.arn } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: awsKeys.subscriptions(topic) }),
  });
  return (
    <tr className="border-t">
      <td className="py-2">{subscription.protocol}</td>
      <td className="break-all py-2 font-mono text-xs">{subscription.endpoint}</td>
      <td className="py-2 text-right">
        <ConfirmDialog
          title={t("aws.sns.unsubscribe")}
          description={
            <>
              <p>{t("aws.sns.unsubscribeDescription", { endpoint: subscription.endpoint })}</p>
              <MutationError mutation={unsubscribe} />
            </>
          }
          confirmLabel={t("aws.sns.unsubscribe")}
          onConfirm={() => unsubscribe.mutateAsync()}
          trigger={
            <Button variant="outline" size="sm">
              {t("aws.sns.unsubscribe")}
            </Button>
          }
        />
      </td>
    </tr>
  );
}

/** A topic: its subscriptions, subscribing a queue, publishing and delete. */
export function TopicPage({ topic }: { topic: string }) {
  // keyed so that moving to another topic never carries drafts over
  return <TopicView key={topic} name={topic} />;
}

function TopicView({ name }: { name: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const topics = useTopics();
  const subscriptions = useSubscriptions(name);
  const [subscribing, setSubscribing] = useState(false);

  const removeTopic = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/api/v1/services/aws/sns/topics/{name}", { params: { path: { name } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/aws" });
      await queryClient.invalidateQueries({ queryKey: awsKeys.topics });
    },
  });

  const error = topics.error ?? subscriptions.error;
  if (error) return <ErrorState title={t("aws.sns.loadFailed")} cause={toProblem(error)} />;
  const topic = topics.data?.find((candidate) => candidate.name === name);
  if (!topics.data || !subscriptions.data) return <Skeleton className="h-32" />;
  if (!topic) return <ErrorState title={t("aws.sns.loadFailed")} cause={name} />;

  return (
    <section aria-label={name} className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[{ label: t("aws.groups.sns") }, { label: name }]}
        title={name}
        actions={
          <ConfirmDialog
            title={t("aws.sns.deleteTopic")}
            description={
              <>
                <p>{t("aws.sns.deleteTopicDescription", { name })}</p>
                <MutationError mutation={removeTopic} />
              </>
            }
            confirmLabel={t("aws.sns.deleteTopic")}
            typeToConfirm={name}
            onConfirm={() => removeTopic.mutateAsync()}
            trigger={<Button variant="danger">{t("aws.sns.deleteTopic")}</Button>}
          />
        }
      />
      <div className="flex items-center gap-3">
        <h2 className="font-semibold">{t("aws.sns.subscriptions")}</h2>
        <Button variant="outline" size="sm" className="ml-auto" onClick={() => setSubscribing(true)}>
          {t("aws.sns.subscribeQueue")}
        </Button>
      </div>
      {subscriptions.data.length === 0 ? (
        <p className="text-text-muted text-sm">{t("aws.sns.noSubscriptions")}</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-text-muted">
            <tr>
              <th className="py-1 font-medium">{t("aws.sns.protocol")}</th>
              <th className="py-1 font-medium">{t("aws.sns.endpoint")}</th>
              <th>
                <span className="sr-only">{t("aws.sns.actions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.data.map((subscription) => (
              <SubscriptionRow key={subscription.arn} topic={name} subscription={subscription} />
            ))}
          </tbody>
        </table>
      )}
      <h2 className="font-semibold">{t("aws.sns.publish")}</h2>
      <PublishForm topic={topic} />
      <SubscribeQueueDialog topic={name} open={subscribing} onOpenChange={setSubscribing} />
    </section>
  );
}
