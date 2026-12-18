import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PayloadViewer } from "@/components/payload/PayloadViewer";
import { formatPayload } from "@/components/payload/payload-format";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toProblem } from "../../api";
import {
  mockLabel,
  mockPath,
  newMockPath,
  type RequestDetails,
  useMocks,
  useRequest,
  type WireMockContent,
  type WireMockHeader,
} from "../api";

/** The badge tone of an HTTP status: whether the answer went well, not whether a mock matched. */
const statusTone = (status: number) => (status >= 500 ? "danger" : status >= 400 ? "warning" : "success");

/** The size of a base64 payload in bytes. */
const byteLength = (base64: string) => {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return (base64.length / 4) * 3 - padding;
};

function Headers({ headers }: { headers: WireMockHeader[] }) {
  const { t } = useTranslation();
  if (headers.length === 0)
    return <p className="text-sm text-text-muted">{t("wiremock.request.noHeaders")}</p>;
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 font-mono text-xs">
      {headers.map((header, index) => (
        // a header may repeat, so the position tells them apart
        // biome-ignore lint/suspicious/noArrayIndexKey: headers have no id and never reorder
        <div key={index} className="contents">
          <dt className="text-text-muted">{header.name}</dt>
          <dd className="break-all">{header.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Body({ content }: { content?: WireMockContent | null }) {
  const { t } = useTranslation();
  if (!content) return <p className="text-sm text-text-muted">{t("wiremock.request.noBody")}</p>;
  if (content.base64)
    return (
      <Badge className="self-start">
        {t("wiremock.request.binary", { count: byteLength(content.text) })}
      </Badge>
    );
  return (
    <PayloadViewer value={content.text} language={formatPayload(content.text, "json").ok ? "json" : "text"} />
  );
}

function Side({
  title,
  headers,
  body,
}: {
  title: string;
  headers: WireMockHeader[];
  body?: WireMockContent | null;
}) {
  const { t } = useTranslation();
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <h2 className="font-semibold">{title}</h2>
      <h3 className="font-medium text-sm">{t("wiremock.request.headers")}</h3>
      <Headers headers={headers} />
      <h3 className="font-medium text-sm">{t("wiremock.request.body")}</h3>
      <Body content={body} />
    </section>
  );
}

/** The mock that answered, linked, or how to make one when none did. */
function Match({ summary }: { summary: RequestDetails["summary"] }) {
  const { t } = useTranslation();
  const mocks = useMocks();
  if (!summary.matched || !summary.mockId)
    return (
      <p className="flex flex-wrap items-center gap-3 text-sm">
        <span>{t("wiremock.request.noMatch")}</span>
        <Link {...newMockPath(summary.id)} className="text-accent-text underline">
          {t("wiremock.request.createFrom")}
        </Link>
      </p>
    );
  const mock = mocks.data?.find((m) => m.id === summary.mockId);
  return (
    <p className="text-sm">
      {t("wiremock.request.matchedBy")}{" "}
      <Link to={mockPath(summary.mockId)} className="text-accent-text underline">
        {mock
          ? mockLabel(mock)
          : mocks.isPending
            ? summary.mockId
            : t("wiremock.request.deletedMock", { id: summary.mockId })}
      </Link>
    </p>
  );
}

/** One request of the journal: what came in, what went out, and the mock that answered. */
export function RequestPage({ request }: { request: string }) {
  const { t, i18n } = useTranslation();
  const details = useRequest(request);

  if (details.isError)
    return (
      <ErrorState
        title={
          (details.error as { status?: number } | null)?.status === 404
            ? t("wiremock.request.notFound")
            : t("wiremock.request.loadFailed")
        }
        cause={toProblem(details.error)}
      />
    );
  if (details.isPending) return <Skeleton className="h-32" />;
  const { summary, requestHeaders, requestBody, responseHeaders, responseBody } = details.data;
  const time = new Intl.DateTimeFormat(i18n.language, { dateStyle: "short", timeStyle: "medium" }).format(
    new Date(summary.loggedAt),
  );

  return (
    <article className="flex flex-col gap-4">
      <ResourceHeader
        breadcrumb={[
          { label: t("wiremock.request.breadcrumb"), to: "/services/wiremock" },
          { label: `${summary.method} ${summary.url}` },
        ]}
        title={`${summary.method} ${summary.url}`}
        status={
          <>
            <Badge tone={statusTone(summary.status)}>{summary.status}</Badge>
            <span className="text-sm text-text-muted">{time}</span>
          </>
        }
      />
      <Match summary={summary} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Side title={t("wiremock.request.section")} headers={requestHeaders} body={requestBody} />
        <Side title={t("wiremock.request.response")} headers={responseHeaders} body={responseBody} />
      </div>
    </article>
  );
}
