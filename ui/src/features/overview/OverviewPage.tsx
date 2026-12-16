import { RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PlatformView } from "@/api/types";
import { ActivityFeed } from "@/components/activity/ActivityFeed";
import { ConnectionBlock } from "@/components/connection/ConnectionBlock";
import { CodeBlock } from "@/components/feedback/CodeBlock";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ServiceCard } from "@/components/service/ServiceCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useEventStream } from "./useEventStream";
import { usePlatform, useReload } from "./usePlatform";

const DOCKER_RUN =
  'docker run --rm --name stackemu -v /var/run/docker.sock:/var/run/docker.sock -v "$PWD":/project:ro -p 127.0.0.1:7070:7070 ghcr.io/erf88/stackemu:1';
const EXAMPLE = "version: 1\nproject: shop\nservices:\n  aws:\n    s3:\n      buckets: [uploads]";
const SERVICES_EXAMPLE = "services:\n  aws:\n    s3:\n      buckets: [uploads]";

/** The first page: is StackEmu working, which services run, and how to connect to them. */
export function OverviewPage() {
  const { t } = useTranslation();
  const platform = usePlatform();
  useEventStream();

  if (platform.isPending) return <p className="p-6 text-text-muted">{t("app.loading")}</p>;
  if (platform.isError)
    return (
      <Page>
        <ErrorState title={t("overview.loadFailed")} cause={t("overview.loadFailedCause")} />
      </Page>
    );
  return <Page>{content(platform.data)}</Page>;

  function content(view: PlatformView) {
    if (!view.runtime.available)
      return (
        <ErrorState
          title={t("overview.dockerTitle")}
          cause={
            <div className="flex flex-col gap-2">
              <p>{view.runtime.detail}</p>
              <p>{t("overview.dockerFix")}</p>
              <CodeBlock code={DOCKER_RUN} language="shell" copyLabel={t("code.copy")} />
            </div>
          }
        />
      );
    if (view.config.state === "missing")
      return (
        <EmptyState
          title={t("overview.missingTitle")}
          description={t("overview.missingDescription")}
          action={<ReloadButton />}
        >
          <CodeBlock code={EXAMPLE} language="yaml" copyLabel={t("code.copy")} />
        </EmptyState>
      );
    if (view.config.state === "invalid")
      return (
        <ErrorState
          title={t("overview.invalidTitle")}
          cause={
            <ul className="flex flex-col gap-1">
              {view.config.errors.map((error) => (
                <li key={`${error.path}-${error.message}`}>
                  <code className="font-mono">{error.path}</code> {error.message}
                  {error.line !== undefined && (
                    <span className="text-text-muted">
                      {" "}
                      ({t("overview.errorLine", { line: error.line })})
                    </span>
                  )}
                </li>
              ))}
            </ul>
          }
          action={<ReloadButton />}
        />
      );
    if (view.services.length === 0)
      return (
        <EmptyState
          title={t("overview.noServicesTitle")}
          description={t("overview.noServicesDescription")}
          action={<ReloadButton />}
        >
          <CodeBlock code={SERVICES_EXAMPLE} language="yaml" copyLabel={t("code.copy")} />
        </EmptyState>
      );
    const ready = view.services.filter((s) => s.status === "ready").length;
    return (
      <div className="flex flex-col gap-8">
        <header className="flex flex-wrap items-center gap-3">
          <h1 className="font-semibold text-xl">{view.config.project}</h1>
          <Badge tone={ready === view.services.length ? "success" : "neutral"}>
            {t("overview.readyCount", { ready, total: view.services.length })}
          </Badge>
          <span className="ml-auto">
            <ReloadButton />
          </span>
        </header>
        <Section title={t("nav.services")}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
            {view.services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        </Section>
        <Section title={t("overview.connections")}>
          <ConnectionBlock
            groups={view.services
              .filter((s) => s.connections.length > 0)
              .map((s) => ({ title: s.displayName, connections: s.connections }))}
          />
        </Section>
        <Section title={t("activity.title")}>
          <ActivityFeed items={view.activity} />
        </Section>
      </div>
    );
  }
}

function Page({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6">{children}</div>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold text-base">{title}</h2>
      {children}
    </section>
  );
}

function ReloadButton() {
  const { t } = useTranslation();
  const reload = useReload();
  return (
    <Button variant="outline" onClick={() => reload.mutate()} disabled={reload.isPending}>
      <RefreshCw aria-hidden className={reload.isPending ? "motion-safe:animate-spin" : undefined} />
      {t("overview.reload")}
    </Button>
  );
}
