import "@/i18n";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http } from "msw";
import { expect, it } from "vitest";
import { FakeEventSource } from "@/test/event-source";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import type { RequestSummary } from "../api";
import { useJournalStream } from "./useJournalStream";

const request = (n: number): RequestSummary => ({
  id: `r${n}`,
  loggedAt: "2026-12-16T10:00:00Z",
  method: "GET",
  url: `/orders/${n}`,
  status: 200,
  matched: true,
  mockId: "m",
});
const batch = (from: number, count: number) => ({
  requests: Array.from({ length: count }, (_, i) => request(from + i)),
});

it("addsBatchesNewestFirst", () => {
  const { result } = renderHook(() => useJournalStream());
  expect(result.current.state).toBe("connecting");

  act(() => {
    FakeEventSource.latest().emit("requests", batch(1, 2));
    FakeEventSource.latest().emit("requests", batch(3, 1));
  });

  expect(result.current.rows.map((r) => r.id)).toEqual(["r3", "r2", "r1"]);
  expect(result.current.received).toBe(3);
  expect(result.current.state).toBe("live");
  expect(FakeEventSource.latest().url).toBe("/api/v1/services/wiremock/requests/stream");
});

it("capsAtAThousandRows", () => {
  const { result } = renderHook(() => useJournalStream());

  act(() => {
    FakeEventSource.latest().emit("requests", batch(0, 600));
    FakeEventSource.latest().emit("requests", batch(600, 600));
  });

  expect(result.current.rows).toHaveLength(1000);
  expect(result.current.rows[0]?.id).toBe("r1199");
  expect(result.current.rows.at(-1)?.id).toBe("r200");
  expect(result.current.received).toBe(1200);
});

it("reportsARefusalWithItsProblem", async () => {
  server.use(
    http.get("/api/v1/services/wiremock/requests/stream", () =>
      problemResponse(409, "service-not-ready", "WireMock is starting"),
    ),
  );
  const { result } = renderHook(() => useJournalStream());

  act(() => FakeEventSource.latest().fail());

  await waitFor(() =>
    expect(result.current.error).toBe("The service is not ready yet. WireMock is starting"),
  );
  expect(result.current.state).toBe("stopped");
});

it("aFailedEventStopsWithItsProblem", () => {
  const { result } = renderHook(() => useJournalStream());
  act(() => FakeEventSource.latest().emit("requests", batch(1, 1)));

  act(() =>
    FakeEventSource.latest().emit("failed", {
      type: "urn:stackemu:problem:service-unreachable",
      title: "Unreachable",
      status: 503,
      detail: "WireMock did not answer in time",
    }),
  );

  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toContain("WireMock did not answer in time");
  expect(FakeEventSource.latest().closed).toBe(true);
});

it("resetEmptiesTheRows", () => {
  const { result } = renderHook(() => useJournalStream());
  act(() => FakeEventSource.latest().emit("requests", batch(1, 3)));

  act(() => result.current.reset());

  expect(result.current.rows).toEqual([]);
  expect(result.current.received).toBe(0);
  expect(result.current.state).toBe("connecting");
  expect(FakeEventSource.instances).toHaveLength(2);
  expect(FakeEventSource.instances[0]?.closed).toBe(true);
});
