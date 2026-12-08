import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Upload } from "lucide-react";
import { type DragEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/api/client";
import { ConfirmDialog } from "@/components/dialog/ConfirmDialog";
import { ErrorState } from "@/components/feedback/ErrorState";
import { ResourceHeader } from "@/components/resource/ResourceHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { awsKeys, problemKind, toProblem, unwrap, uploadObject, useObjects } from "../api";
import { formatBytes } from "./format";
import { ObjectPanel } from "./ObjectPanel";

const ROUTE = "/services/aws/s3/$bucket";

/** A bucket as folders and objects: browse by prefix, upload, open an object in the side panel, delete the bucket. */
export function BucketPage({
  bucket,
  prefix,
  objectKey,
}: {
  bucket: string;
  prefix: string;
  objectKey?: string;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const objects = useObjects(bucket, prefix);
  const fileInput = useRef<HTMLInputElement>(null);

  const upload = useMutation({
    mutationFn: (file: File) => uploadObject(bucket, prefix + file.name, file),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: awsKeys.bucketObjects(bucket) }),
  });
  const removeBucket = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/api/v1/services/aws/s3/buckets/{bucket}", { params: { path: { bucket } } })),
    onSuccess: async () => {
      await navigate({ to: "/services/aws" });
      await queryClient.invalidateQueries({ queryKey: awsKeys.buckets });
    },
  });

  const send = (files: FileList | null) => {
    for (const file of files ?? []) upload.mutate(file);
  };
  const drop = (event: DragEvent) => {
    event.preventDefault();
    send(event.dataTransfer.files);
  };

  const names = [bucket, ...prefix.split("/").filter(Boolean)];
  const breadcrumb = names.map((label, index) =>
    index === names.length - 1
      ? { label }
      : {
          label,
          to: `/services/aws/s3/${bucket}`,
          search: index === 0 ? undefined : { prefix: `${names.slice(1, index + 1).join("/")}/` },
        },
  );

  const pages = objects.data?.pages ?? [];
  const folders = pages.flatMap((page) => page.prefixes);
  const files = pages.flatMap((page) => page.objects);
  const close = () => navigate({ to: ROUTE, params: { bucket }, search: { prefix: prefix || undefined } });

  const bucketError = removeBucket.isError
    ? problemKind(removeBucket.error) === "conflict"
      ? t("aws.s3.bucketNotEmpty")
      : toProblem(removeBucket.error)
    : null;

  return (
    <div className="flex gap-6">
      <section
        aria-label={bucket}
        className="flex min-w-0 flex-1 flex-col gap-4"
        onDragOver={(event) => event.preventDefault()}
        onDrop={drop}
      >
        <ResourceHeader
          breadcrumb={breadcrumb}
          title={bucket}
          actions={
            <>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                aria-label={t("aws.s3.uploadFiles")}
                onChange={(event) => {
                  send(event.target.files);
                  event.target.value = "";
                }}
              />
              <Button variant="outline" onClick={() => fileInput.current?.click()}>
                <Upload aria-hidden />
                {t("aws.s3.uploadFiles")}
              </Button>
              <ConfirmDialog
                title={t("aws.s3.deleteBucket")}
                description={
                  <>
                    <p>{t("aws.s3.deleteBucketDescription", { name: bucket })}</p>
                    {bucketError && (
                      <p role="alert" className="mt-2 text-danger">
                        {bucketError}
                      </p>
                    )}
                  </>
                }
                confirmLabel={t("aws.s3.deleteBucket")}
                typeToConfirm={bucket}
                onConfirm={() => removeBucket.mutateAsync()}
                trigger={<Button variant="danger">{t("aws.s3.deleteBucket")}</Button>}
              />
            </>
          }
        />
        <p className="text-text-muted text-xs">{t("aws.s3.dropHint", { path: `${bucket}/${prefix}` })}</p>
        {upload.isError && (
          <p role="alert" className="text-danger text-sm">
            {t("aws.s3.uploadFailed", { cause: toProblem(upload.error) })}
          </p>
        )}
        {objects.isError ? (
          <ErrorState title={t("aws.s3.loadFailed")} cause={toProblem(objects.error)} />
        ) : objects.isPending ? (
          <Skeleton className="h-32" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("aws.s3.name")}</TableHead>
                  <TableHead>{t("aws.s3.size")}</TableHead>
                  <TableHead>{t("aws.s3.modified")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {folders.map((folder) => (
                  <TableRow key={folder}>
                    <TableCell colSpan={3}>
                      <Link
                        to={ROUTE}
                        params={{ bucket }}
                        search={{ prefix: folder }}
                        className="text-accent-text hover:underline"
                      >
                        {folder.slice(prefix.length)}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
                {files.map((file) => (
                  <TableRow key={file.key}>
                    <TableCell>
                      <Link
                        to={ROUTE}
                        params={{ bucket }}
                        search={{ prefix: prefix || undefined, key: file.key }}
                        aria-current={file.key === objectKey ? "true" : undefined}
                        className="text-accent-text hover:underline aria-[current=true]:font-semibold"
                      >
                        {file.key.slice(prefix.length)}
                      </Link>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatBytes(file.size)}</TableCell>
                    <TableCell>{new Date(file.lastModified).toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {folders.length + files.length === 0 && (
              <p className="text-text-muted text-sm">{t("aws.s3.empty")}</p>
            )}
            {objects.hasNextPage && (
              <Button
                variant="outline"
                className="self-start"
                disabled={objects.isFetchingNextPage}
                onClick={() => objects.fetchNextPage()}
              >
                {t("aws.s3.loadMore")}
              </Button>
            )}
          </>
        )}
      </section>
      {objectKey && <ObjectPanel key={objectKey} bucket={bucket} objectKey={objectKey} onClose={close} />}
    </div>
  );
}
