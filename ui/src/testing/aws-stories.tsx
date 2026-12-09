import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { awsKeys, type ObjectDetails, type ObjectListing } from "@/services/aws/api";

/** A query client already holding what a story shows, so no request is made. */
export function seededClient(seed: (client: QueryClient) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY, retryOnMount: false } },
  });
  seed(client);
  return client;
}

export const WithClient = ({ client, children }: { client: QueryClient; children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

export const listing = (bucket: string, prefix: string, page: ObjectListing) => (client: QueryClient) =>
  client.setQueryData(awsKeys.objects(bucket, prefix), { pages: [page], pageParams: [undefined] });

export const details = (key: string, size: number, contentType: string): ObjectDetails => ({
  key,
  size,
  contentType,
  lastModified: "2026-12-03T10:00:00Z",
  etag: '"9e107d9d372bb6826bd81d3542a419d6"',
  metadata: {},
});

/** Marks `queryKey` as loading for good: a fetch that never settles, which the page's own query then joins. */
export const pending = (queryKey: readonly unknown[]) => (client: QueryClient) => {
  void client
    .getQueryCache()
    .build(client, { queryKey })
    .fetch({ queryFn: () => new Promise(() => {}) });
};

/** Marks `queryKey` as failed with a problem+json error, the way the platform reports a service that is not ready. */
export const failed = (queryKey: readonly unknown[]) => (client: QueryClient) => {
  client
    .getQueryCache()
    .build(client, { queryKey })
    .setState({
      status: "error",
      fetchStatus: "idle",
      error: {
        type: "urn:stackemu:problem:service-not-ready",
        title: "service-not-ready",
        status: 409,
        detail: "AWS is still starting",
      } as unknown as Error,
      errorUpdateCount: 1,
    });
};
