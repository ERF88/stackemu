import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { MutationError } from "@/components/feedback/MutationError";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { unwrap } from "../../api";
import { kafkaKeys, type TopicDetails } from "../api";

type Entry = TopicDetails["config"][number];

/** Every setting of a topic, the ones changed from the broker's default first; the editable ones are inputs. */
export function TopicConfigForm({ topic }: { topic: TopicDetails }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const changed: Record<string, string> = {};
  for (const { name, value, editable } of topic.config)
    if (editable && draft[name] !== undefined && draft[name] !== value) changed[name] = draft[name];
  const save = useMutation({
    mutationFn: () =>
      unwrap(
        api.PATCH("/api/v1/services/kafka/topics/{name}/config", {
          params: { path: { name: topic.name } },
          body: { config: changed },
        }),
      ),
    onSuccess: async () => {
      setDraft({});
      await queryClient.invalidateQueries({ queryKey: kafkaKeys.topic(topic.name) });
    },
  });

  const row = (entry: Entry) => (
    <div key={entry.name} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      {entry.editable ? (
        <>
          <Label htmlFor={`config-${entry.name}`} className="shrink-0 break-all font-mono text-xs sm:w-72">
            {entry.name}
          </Label>
          <Input
            id={`config-${entry.name}`}
            autoComplete="off"
            value={draft[entry.name] ?? entry.value}
            onChange={(event) => {
              setDraft({ ...draft, [entry.name]: event.target.value });
              save.reset();
            }}
          />
        </>
      ) : (
        <>
          <span className="shrink-0 break-all font-mono text-xs sm:w-72">{entry.name}</span>
          <span className="break-all font-mono text-text-muted text-xs">{entry.value}</span>
        </>
      )}
    </div>
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-3">
      {topic.config.filter((entry) => !entry.isDefault).map(row)}
      <details className="flex flex-col gap-3">
        <summary className="cursor-pointer text-text-muted text-sm">{t("kafka.topic.defaults")}</summary>
        <div className="mt-3 flex flex-col gap-3">
          {topic.config.filter((entry) => entry.isDefault).map(row)}
        </div>
      </details>
      <MutationError mutation={save} />
      {save.isSuccess && (
        <p role="status" className="text-success text-sm">
          {t("kafka.topic.configSaved")}
        </p>
      )}
      <Button
        type="submit"
        className="self-start"
        disabled={Object.keys(changed).length === 0 || save.isPending}
      >
        {t("kafka.topic.saveConfig")}
      </Button>
    </form>
  );
}
