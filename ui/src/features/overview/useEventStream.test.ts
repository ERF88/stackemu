import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { expect, it } from "vitest";
import type { PlatformView } from "@/api/types";
import { FakeEventSource } from "@/test/event-source";
import { platform, service } from "@/testing/fixtures";
import { testQueryClient } from "@/testing/render";
import { useEventStream } from "./useEventStream";
import { PLATFORM_KEY } from "./usePlatform";

it("serviceStateEventUpdatesTheCache", () => {
  const client = testQueryClient();
  client.setQueryData(PLATFORM_KEY, platform());
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  renderHook(() => useEventStream(), { wrapper });

  act(() => {
    FakeEventSource.latest().emit(
      "service-state",
      service({ id: "kafka", displayName: "Kafka", status: "ready" }),
    );
    FakeEventSource.latest().emit("activity", {
      at: "2026-12-07T22:00:00Z",
      level: "INFO",
      messageKey: "activity.serviceReady",
      args: { service: "kafka" },
    });
  });

  const view = client.getQueryData<PlatformView>(PLATFORM_KEY);
  expect(FakeEventSource.latest().url).toBe("/api/v1/events");
  expect(view?.services.find((s) => s.id === "kafka")?.status).toBe("ready");
  expect(view?.services).toHaveLength(4);
  expect(view?.activity[0]?.args.service).toBe("kafka");
});

it("serviceRemovedDropsTheServiceFromTheCachedPlatformView", () => {
  const client = testQueryClient();
  client.setQueryData(PLATFORM_KEY, platform());
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  renderHook(() => useEventStream(), { wrapper });
  const before = client.getQueryData<PlatformView>(PLATFORM_KEY)?.services ?? [];
  const removed = before[0]?.id ?? "";

  act(() => FakeEventSource.latest().emit("service-removed", { serviceId: removed }));

  const after = client.getQueryData<PlatformView>(PLATFORM_KEY)?.services ?? [];
  expect(after.map((s) => s.id)).not.toContain(removed);
  expect(after).toHaveLength(before.length - 1);
});
