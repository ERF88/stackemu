import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { components } from "@/api/schema";
import { retry, unwrap } from "../api";

export type MockSummary = components["schemas"]["MockSummary"];
export type RequestSummary = components["schemas"]["RequestSummary"];
export type RequestDetails = components["schemas"]["RequestDetails"];
export type JournalBatch = components["schemas"]["JournalBatch"];
export type WireMockContent = components["schemas"]["WireMockContent"];
export type WireMockHeader = components["schemas"]["WireMockHeader"];
/** A WireMock stub mapping as the admin API speaks it; the API passes it through untouched. */
export type Mapping = Record<string, unknown>;

/** Query keys for the WireMock pages; the mocks key is the prefix of one mock's, so invalidating it refreshes both. */
export const wiremockKeys = {
  mocks: ["wiremock", "mocks"] as const,
  mock: (id: string) => ["wiremock", "mocks", id] as const,
  request: (id: string) => ["wiremock", "requests", id] as const,
};

export const EXPORT_URL = "/api/v1/services/wiremock/mocks/export";

/** Router paths with the id as one segment. */
export const mockPath = (id: string) => `/services/wiremock/mocks/${encodeURIComponent(id)}`;
export const requestPath = (id: string) => `/services/wiremock/requests/${encodeURIComponent(id)}`;
/** The page to create a mock, optionally prefilled from a journal request. */
export const newMockPath = (fromRequest?: string) =>
  fromRequest === undefined
    ? { to: "/services/wiremock/mocks/new" as const }
    : { to: "/services/wiremock/mocks/new" as const, search: { from: fromRequest } };

/** What a mock is called in lists: its name, else the request it matches. */
export const mockLabel = (mock: MockSummary) => (mock.name ? mock.name : `${mock.method} ${mock.url}`);

/** Every mock, refreshed every 5 s so a change made by a file or another client shows up. */
export const useMocks = () =>
  useQuery({
    queryKey: wiremockKeys.mocks,
    queryFn: () => unwrap<MockSummary[]>(api.GET("/api/v1/services/wiremock/mocks")),
    refetchInterval: 5000,
    retry,
  });

export const useMock = (id: string) =>
  useQuery({
    queryKey: wiremockKeys.mock(id),
    queryFn: () =>
      unwrap<Mapping>(api.GET("/api/v1/services/wiremock/mocks/{id}", { params: { path: { id } } })),
    retry,
  });

export const useRequest = (id: string) =>
  useQuery({
    queryKey: wiremockKeys.request(id),
    queryFn: () =>
      unwrap<RequestDetails>(
        api.GET("/api/v1/services/wiremock/requests/{id}", { params: { path: { id } } }),
      ),
    retry,
  });

/** Creates a mock; the answer is the mapping as stored (with its id). */
export const useCreateMock = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mapping: Mapping) =>
      unwrap<Mapping>(api.POST("/api/v1/services/wiremock/mocks", { body: mapping })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: wiremockKeys.mocks }),
  });
};

export const useUpdateMock = (id: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (mapping: Mapping) =>
      unwrap<Mapping>(
        api.PUT("/api/v1/services/wiremock/mocks/{id}", {
          params: { path: { id } },
          body: mapping,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: wiremockKeys.mocks }),
  });
};

export const useDeleteMock = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      unwrap(api.DELETE("/api/v1/services/wiremock/mocks/{id}", { params: { path: { id } } })),
    // only the list is refetched: asking for the gone mock would flash "not found" on its page before it leaves
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: wiremockKeys.mock(id), exact: true });
      return queryClient.invalidateQueries({ queryKey: wiremockKeys.mocks, exact: true });
    },
  });
};

/** Empties the request journal; the live list drops its rows by itself, so nothing is invalidated. */
export const useClearJournal = () =>
  useMutation({ mutationFn: () => unwrap(api.DELETE("/api/v1/services/wiremock/requests")) });
