import { Link } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { EmptyState } from "@/components/feedback/EmptyState";
import { MutationError } from "@/components/feedback/MutationError";
import { LiveTable } from "@/components/live/LiveTable";
import { Button } from "@/components/ui/button";
import { usePlatform } from "@/features/overview/usePlatform";
import { newMockPath, type RequestSummary, requestPath, useClearJournal } from "../api";
import { useJournalStream } from "./useJournalStream";

/** The base URL an application sends its requests to, from the service's connection info. */
function useBaseUrl() {
  const { data } = usePlatform();
  return data?.services.find((s) => s.id === "wiremock")?.connections.find((c) => c.key === "wiremock.url")
    ?.value;
}

/** The request journal live: every request WireMock saw, the ones no mock matched highlighted. */
export function JournalPage() {
  const { t, i18n } = useTranslation();
  const switchId = useId();
  const stream = useJournalStream();
  const clear = useClearJournal();
  const baseUrl = useBaseUrl();
  const [paused, setPaused] = useState(false);
  const [onlyUnmatched, setOnlyUnmatched] = useState(false);
  // a new or reopened stream starts live, never held on the previous one
  const [seen, setSeen] = useState(stream.generation);
  if (seen !== stream.generation) {
    setSeen(stream.generation);
    setPaused(false);
  }

  const unmatched = stream.rows.filter((r) => !r.matched).length;
  // the table wants the oldest first, and only the rows the filter keeps
  const shown = useMemo(
    () => stream.rows.filter((r) => !onlyUnmatched || !r.matched).toReversed(),
    [stream.rows, onlyUnmatched],
  );
  const formatTime = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "medium" }),
    [i18n.language],
  );

  const columns = [
    {
      id: "time",
      header: t("wiremock.journal.time"),
      cell: (r: RequestSummary) => formatTime.format(new Date(r.loggedAt)),
      width: "11rem",
    },
    {
      id: "method",
      header: t("wiremock.journal.method"),
      cell: (r: RequestSummary) => r.method,
      width: "6rem",
    },
    {
      id: "url",
      header: t("wiremock.journal.url"),
      cell: (r: RequestSummary) => (
        <Link to={requestPath(r.id)} className="text-accent-text underline">
          {r.url}
        </Link>
      ),
    },
    {
      id: "status",
      header: t("wiremock.journal.status"),
      cell: (r: RequestSummary) => r.status,
      width: "5rem",
    },
    {
      id: "result",
      header: t("wiremock.journal.result"),
      width: "14rem",
      cell: (r: RequestSummary) =>
        r.matched ? (
          t("wiremock.journal.matched")
        ) : (
          <span className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 font-medium text-warning">
              <TriangleAlert role="img" aria-label={t("wiremock.journal.unmatchedIcon")} className="size-4" />
              {t("wiremock.journal.unmatched")}
            </span>
            <Link {...newMockPath(r.id)} className="text-accent-text underline">
              {t("wiremock.journal.createMock")}
            </Link>
          </span>
        ),
    },
  ];

  const empty =
    stream.rows.length > 0 ? (
      <p className="p-6 text-center text-sm text-text-muted">{t("wiremock.journal.noneUnmatched")}</p>
    ) : (
      <EmptyState
        title={t("wiremock.journal.emptyTitle")}
        description={
          baseUrl
            ? t("wiremock.journal.emptyDescription", { url: baseUrl })
            : t("wiremock.journal.emptyNoUrl")
        }
      />
    );

  return (
    <section aria-label={t("wiremock.journal.title")} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-semibold text-lg">{t("wiremock.journal.title")}</h1>
        <span className="text-sm text-text-muted">
          {t("wiremock.journal.unmatchedCount", { count: unmatched })}
        </span>
        <label htmlFor={switchId} className="ml-auto flex items-center gap-2 text-sm">
          <input
            id={switchId}
            type="checkbox"
            role="switch"
            aria-checked={onlyUnmatched}
            checked={onlyUnmatched}
            onChange={(event) => setOnlyUnmatched(event.target.checked)}
          />
          {t("wiremock.journal.onlyUnmatched")}
        </label>
        <span role="status" className="text-sm text-text-muted">
          {t(`wiremock.journal.${stream.state}`)}
        </span>
        <Button variant="outline" onClick={() => setPaused(!paused)}>
          {paused ? t("wiremock.journal.resume") : t("wiremock.journal.pause")}
        </Button>
        <ConfirmDialog
          title={t("wiremock.journal.clearTitle")}
          description={
            <>
              <p>{t("wiremock.journal.clearDescription")}</p>
              <MutationError mutation={clear} />
            </>
          }
          confirmLabel={t("wiremock.journal.clear")}
          onConfirm={async () => {
            await clear.mutateAsync();
            stream.reset();
          }}
          trigger={<Button variant="outline">{t("wiremock.journal.clear")}</Button>}
        />
      </div>
      {stream.state === "stopped" && (
        <div role="alert" className="flex items-center gap-3 rounded-md border border-danger p-3 text-sm">
          <span>{stream.error}</span>
          <Button variant="outline" size="sm" onClick={stream.reset}>
            {t("wiremock.journal.reconnect")}
          </Button>
        </div>
      )}
      <div className="flex h-[32rem] flex-col">
        <LiveTable
          // a reopened stream or another filter gets a new table, so one frozen on the old rows does not outlive it
          key={`${stream.generation}:${onlyUnmatched}`}
          rows={shown}
          received={onlyUnmatched ? shown.length : stream.received}
          rowKey={(r) => r.id}
          columns={columns}
          paused={paused}
          onPausedChange={setPaused}
          label={t("wiremock.journal.title")}
          rowClassName={(r) => (r.matched ? undefined : "bg-warning-bg")}
          empty={empty}
        />
      </div>
    </section>
  );
}
