import "@/i18n";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, HttpResponse, http } from "msw";
import { StrictMode } from "react";
import { expect, it, vi } from "vitest";
import { FakeEventSource } from "@/test/event-source";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import type { StreamOptions } from "../api";
import { type KafkaMessage, useTopicStream } from "./useTopicStream";

const message = (offset: number): KafkaMessage => ({
  partition: 0,
  offset,
  timestamp: "2026-12-09T10:00:00Z",
  key: { text: `k${offset}`, base64: false },
  value: { text: `v${offset}`, base64: false },
  headers: [],
});
const batch = (from: number, count: number, omitted = 0) => ({
  messages: Array.from({ length: count }, (_, i) => message(from + i)),
  omitted,
});

it("appendsBatchesAndCapsAt1000", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));
  expect(result.current.state).toBe("connecting");

  act(() => {
    FakeEventSource.latest().emit("messages", batch(0, 600));
    FakeEventSource.latest().emit("messages", batch(600, 600, 7));
    FakeEventSource.latest().emit("messages", batch(1200, 0, 3));
  });

  expect(result.current.rows).toHaveLength(1000);
  expect(result.current.rows[0]?.offset).toBe(200);
  expect(result.current.rows.at(-1)?.offset).toBe(1199);
  expect(result.current.received).toBe(1200);
  expect(result.current.omitted).toBe(10);
  expect(result.current.state).toBe("live");
  expect(FakeEventSource.latest().url).toBe(
    "/api/v1/services/kafka/topics/orders/messages/stream?start=latest",
  );
});

it("closesOnFailedAndReportsTheCause", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().emit("failed", { status: 404, detail: "Topic orders not found" }));

  expect(FakeEventSource.latest().closed).toBe(true);
  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toBe("Topic orders not found");
});

it("stopsOnATransportErrorWithoutReconnecting", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));
  act(() => FakeEventSource.latest().onopen?.());

  act(() => FakeEventSource.latest().fail());

  expect(FakeEventSource.latest().closed).toBe(true);
  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toBe("The connection to the stream was lost.");
  expect(FakeEventSource.instances).toHaveLength(1);
});

it("restartOpensANewSourceWithEmptyRows", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));
  act(() => FakeEventSource.latest().emit("messages", batch(0, 2)));
  act(() => FakeEventSource.latest().fail());

  act(() => result.current.restart());

  expect(FakeEventSource.instances).toHaveLength(2);
  expect(result.current.rows).toEqual([]);
  expect(result.current.state).toBe("connecting");
  expect(result.current.error).toBeUndefined();
});

it("reopensWhenTheOptionsChange", () => {
  const { result, rerender, unmount } = renderHook(
    ({ options }: { options: StreamOptions }) => useTopicStream("orders", options),
    { initialProps: { options: { start: "latest" } as StreamOptions } },
  );
  act(() => FakeEventSource.latest().emit("messages", batch(0, 3)));
  const first = FakeEventSource.latest();

  rerender({ options: { start: "earliest", key: "ord" } });

  expect(first.closed).toBe(true);
  expect(FakeEventSource.instances).toHaveLength(2);
  expect(FakeEventSource.latest().url).toContain("start=earliest&key=ord");
  expect(result.current.rows).toEqual([]);
  expect(result.current.received).toBe(0);

  unmount();
  expect(FakeEventSource.latest().closed).toBe(true);
});

const streamUrl = "/api/v1/services/kafka/topics/orders/messages/stream";

it("anOpenFailureShowsTheProblemTheServerAnswers", async () => {
  server.use(http.get(streamUrl, () => problemResponse(409, "service-not-ready", "Kafka is starting")));
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().fail());

  await waitFor(() => expect(result.current.error).toBe("The service is not ready yet. Kafka is starting"));
  expect(result.current.state).toBe("stopped");
  expect(FakeEventSource.latest().closed).toBe(true);
  expect(FakeEventSource.instances).toHaveLength(1);
});

it("anOpenFailureWithoutAProblemIsAConnectionLoss", async () => {
  server.use(http.get(streamUrl, () => HttpResponse.error()));
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().fail());

  await waitFor(() => expect(result.current.error).toBe("The connection to the stream was lost."));
  expect(result.current.state).toBe("stopped");
});

it("kafkaGoingAwayMidStreamStopsWithTheCause", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));
  act(() => FakeEventSource.latest().emit("messages", batch(0, 2)));

  act(() =>
    FakeEventSource.latest().emit("failed", {
      type: "urn:stackemu:problem:service-not-ready",
      title: "Conflict",
      status: 409,
      detail: "Kafka is stopped",
    }),
  );

  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toBe("The service is not ready yet. Kafka is stopped");
  expect(result.current.rows).toHaveLength(2);
  expect(FakeEventSource.latest().closed).toBe(true);
});

it("anUnreadableEventStopsTheStreamInsteadOfThrowing", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().emitRaw("messages", "{not json"));

  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toBe("The stream sent data that could not be read.");
  expect(FakeEventSource.latest().closed).toBe(true);
});

it("anUnreadableFailedEventStillStops", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().emitRaw("failed", "oops"));

  expect(result.current.state).toBe("stopped");
  expect(result.current.error).toBe("The connection to the stream was lost.");
});

it("keepsOneOpenSourceUnderStrictMode", () => {
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }), { wrapper: StrictMode });

  act(() => FakeEventSource.latest().emit("messages", batch(0, 2)));

  expect(FakeEventSource.instances.filter((source) => !source.closed)).toHaveLength(1);
  expect(result.current.rows).toHaveLength(2);
  expect(result.current.state).toBe("live");
});

it("theRefusalProbeGivesUpAfterATimeout", async () => {
  server.use(
    http.get(streamUrl, async () => {
      await delay("infinite");
      return HttpResponse.json({});
    }),
  );
  vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
  const { result } = renderHook(() => useTopicStream("orders", { start: "latest" }));

  act(() => FakeEventSource.latest().fail());

  await waitFor(() => expect(result.current.error).toBe("The connection to the stream was lost."));
  expect(AbortSignal.timeout).toHaveBeenCalled();
  vi.restoreAllMocks();
});
