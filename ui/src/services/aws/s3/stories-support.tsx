import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { awsKeys, type ObjectDetails, type ObjectListing } from "../api";

/** A query client already holding what a story shows, so no request is made. */
export function seededClient(seed: (client: QueryClient) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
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
