import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { PayloadViewer } from "@/components/payload/PayloadViewer";
import type { PayloadLanguage } from "@/components/payload/payload-format";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { awsKeys, objectContentUrl, toProblem, unwrap, useObjectDetails, useObjectText } from "../api";
import { formatBytes } from "./format";

const MAX_PREVIEW_BYTES = 1024 * 1024;
const TEXT_KEY = /\.(json|txt|md|csv|xml|ya?ml|log)$/i;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"];

const mediaType = (contentType?: string) => contentType?.split(";")[0]?.trim().toLowerCase() ?? "";

function previewKind(key: string, contentType: string | undefined, size: number): "image" | "text" | "none" {
  const type = mediaType(contentType);
  if (IMAGE_TYPES.includes(type)) return "image";
  const isText = type.startsWith("text/") || type === "application/json" || TEXT_KEY.test(key);
  return isText && size <= MAX_PREVIEW_BYTES ? "text" : "none";
}

function languageOf(key: string, contentType: string | undefined): PayloadLanguage {
  const type = mediaType(contentType);
  if (type === "application/json" || /\.json$/i.test(key)) return "json";
  return /\.xml$/i.test(key) || type.endsWith("/xml") ? "xml" : "text";
}

/** The chosen object: its metadata, a preview where the content allows one, download and delete. */
export function ObjectPanel({
  bucket,
  objectKey,
  onClose,
}: {
  bucket: string;
  objectKey: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const details = useObjectDetails(bucket, objectKey);
  const kind = details.data ? previewKind(objectKey, details.data.contentType, details.data.size) : "none";
  const text = useObjectText(bucket, objectKey, kind === "text");
  const remove = useMutation({
    mutationFn: () =>
      unwrap(
        api.DELETE("/api/v1/services/aws/s3/buckets/{bucket}/objects", {
          params: { path: { bucket }, query: { key: objectKey } },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: awsKeys.bucketObjects(bucket) });
      onClose();
    },
  });

  return (
    <aside aria-label={objectKey} className="flex w-96 shrink-0 flex-col gap-4 border-l pl-6">
      <div className="flex items-start justify-between gap-2">
        <h2 className="break-all font-semibold">{objectKey}</h2>
        <Button variant="ghost" size="icon" aria-label={t("aws.s3.close")} onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {details.isError ? (
        <ErrorState title={t("aws.s3.loadFailed")} cause={toProblem(details.error)} />
      ) : !details.data ? (
        <Skeleton className="h-24" />
      ) : (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-text-muted">{t("aws.s3.contentType")}</dt>
            <dd>{details.data.contentType}</dd>
            <dt className="text-text-muted">{t("aws.s3.size")}</dt>
            <dd>{formatBytes(details.data.size)}</dd>
            <dt className="text-text-muted">{t("aws.s3.modified")}</dt>
            <dd>{new Date(details.data.lastModified).toLocaleString()}</dd>
            <dt className="text-text-muted">{t("aws.s3.etag")}</dt>
            <dd className="break-all">{details.data.etag}</dd>
          </dl>
          <div className="flex gap-2">
            <a
              className={buttonVariants({ variant: "outline" })}
              href={objectContentUrl(bucket, objectKey, true)}
              download={objectKey.split("/").pop()}
            >
              {t("aws.s3.download")}
            </a>
            <ConfirmDialog
              title={t("aws.s3.deleteObjectTitle")}
              description={
                <>
                  <p>{t("aws.s3.deleteObjectDescription", { key: objectKey })}</p>
                  {remove.isError && (
                    <p role="alert" className="mt-2 text-danger">
                      {toProblem(remove.error)}
                    </p>
                  )}
                </>
              }
              confirmLabel={t("aws.s3.delete")}
              onConfirm={() => remove.mutateAsync()}
              trigger={<Button variant="danger">{t("aws.s3.delete")}</Button>}
            />
          </div>
          {kind === "image" && (
            <img
              src={objectContentUrl(bucket, objectKey)}
              alt={objectKey}
              className="max-h-96 rounded-md border object-contain"
            />
          )}
          {kind === "text" &&
            (text.isError ? (
              <ErrorState title={t("aws.s3.loadFailed")} cause={toProblem(text.error)} />
            ) : text.data === undefined ? (
              <Skeleton className="h-24" />
            ) : (
              <PayloadViewer value={text.data} language={languageOf(objectKey, details.data.contentType)} />
            ))}
          {kind === "none" && <p className="text-text-muted text-sm">{t("aws.s3.noPreview")}</p>}
        </>
      )}
    </aside>
  );
}
