import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { http } from "msw";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@/i18n";
import { FakeEventSource } from "@/test/event-source";
import { problemResponse } from "@/test/handlers";
import { fakeLayout } from "@/test/layout";
import { server } from "@/test/server";
import { MessagesTab } from "./MessagesTab";
import type { KafkaMessage } from "./useTopicStream";

const text = (value: string) => ({ text: value, base64: false });
const message = (offset: number, extra: Partial<KafkaMessage> = {}): KafkaMessage => ({
  partition: 1,
  offset,
  timestamp: "2026-12-09T10:00:00Z",
  key: text(`key-${offset}`),
  value: text(`value-${offset}`),
  headers: [],
  ...extra,
});
/** The row whose offset cell reads `offset`. */
const rowAt = (offset: number) =>
  screen
    .getAllByRole("row")
    .find((row) => within(row).queryAllByRole("gridcell")[1]?.textContent === String(offset)) as HTMLElement;
const emit = (messages: KafkaMessage[], omitted = 0) =>
  act(() => FakeEventSource.latest().emit("messages", { messages, omitted }));

beforeEach(() => {
  fakeLayout();
});
afterEach(() => vi.restoreAllMocks());

it("showsMessagesAsTheyArrive", () => {
  render(<MessagesTab topic="orders" />);

  emit([message(0), message(1)]);
  expect(screen.getByText("● live")).toBeInTheDocument();

  expect(screen.getByRole("row", { name: /key-0/ })).toHaveTextContent("value-0");
  expect(screen.getByRole("row", { name: /key-1/ })).toBeInTheDocument();
  expect(FakeEventSource.latest().url).toContain("start=latest");
});

it("cutsTheValueAt200Characters", () => {
  render(<MessagesTab topic="orders" />);

  emit([message(0, { value: text("x".repeat(300)) })]);

  expect(screen.getByRole("row", { name: /key-0/ })).toHaveTextContent(`${"x".repeat(200)}…`);
});

it("expandsAMessageToItsHeadersAndPrettyValue", () => {
  render(<MessagesTab topic="orders" />);
  emit([
    message(0, {
      value: text('{"id":1,"items":[2,3]}'),
      headers: [{ key: "trace", value: text("abc-123") }],
    }),
  ]);

  fireEvent.click(screen.getByRole("row", { name: /key-0/ }));

  expect(screen.getByText("trace")).toBeInTheDocument();
  expect(screen.getByText("abc-123")).toBeInTheDocument();
  const code = document.querySelector("pre code");
  expect(code?.textContent).toBe('{\n  "id": 1,\n  "items": [\n    2,\n    3\n  ]\n}');
});

it("marksBinaryKeys", () => {
  render(<MessagesTab topic="orders" />);

  emit([message(0, { key: { text: "AAEC", base64: true } })]);

  const row = screen.getByRole("row", { name: /AAEC/ });
  expect(within(row).getByText("binary")).toBeInTheDocument();
});

it("showsTombstonesAndNullKeys", () => {
  render(<MessagesTab topic="orders" />);
  emit([
    message(0, { key: null, value: null, headers: [{ key: "h", value: null }] }),
    message(1, { key: text("k1"), value: null }),
  ]);

  expect(within(rowAt(0)).getByText("null")).toBeInTheDocument();
  expect(within(rowAt(1)).queryByText("null")).not.toBeInTheDocument();
  expect(screen.getAllByText("tombstone")).toHaveLength(2);
  fireEvent.click(rowAt(0));
  const header = screen.getByText("h");
  expect(header.nextElementSibling).toHaveTextContent("null");
});

it("warnsWhenMessagesWereSkipped", () => {
  render(<MessagesTab topic="orders" />);

  emit([message(0)], 42);

  expect(
    screen.getByText("42 messages skipped to keep up. Narrow the stream with a filter or a later start."),
  ).toBeInTheDocument();
});

it("pauseHoldsTheTableAndCountsNewMessages", () => {
  render(<MessagesTab topic="orders" />);
  emit([message(0)]);

  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  emit([message(1), message(2)]);

  expect(screen.queryByRole("row", { name: /key-2/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "2 new messages" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();
});

it("changingTheStartOrFiltersReopensTheStream", () => {
  render(<MessagesTab topic="orders" />);
  emit([message(0)]);

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "earliest" } });
  expect(FakeEventSource.latest().url).toContain("start=earliest");
  expect(screen.queryByRole("row", { name: /key-0/ })).not.toBeInTheDocument();

  const key = screen.getByLabelText("Key");
  fireEvent.change(key, { target: { value: "ord" } });
  expect(FakeEventSource.instances).toHaveLength(2);
  fireEvent.keyDown(key, { key: "Enter" });
  expect(FakeEventSource.latest().url).toContain("key=ord");

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "offset" } });
  fireEvent.change(screen.getByLabelText("Offset"), { target: { value: "5" } });
  fireEvent.blur(screen.getByLabelText("Offset"));
  expect(FakeEventSource.latest().url).toContain("start=offset&offset=5");
});

it("offersToReconnectWhenStopped", () => {
  render(<MessagesTab topic="orders" />);

  act(() => FakeEventSource.latest().emit("failed", { detail: "Topic orders not found" }));

  expect(screen.getByText("Topic orders not found")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));
  expect(FakeEventSource.instances).toHaveLength(2);
});

it("marksBinaryValuesAndHeadersWhenExpanded", () => {
  render(<MessagesTab topic="orders" />);
  emit([
    message(0, {
      value: { text: "3q2+7w==", base64: true },
      headers: [{ key: "h", value: { text: "AQID", base64: true } }],
    }),
  ]);

  fireEvent.click(screen.getByRole("row", { name: /key-0/ }));

  const detail = screen.getByText("Headers").parentElement as HTMLElement;
  expect(within(detail).getAllByText("binary")).toHaveLength(2);
});

it("pauseThenChangingTheStartShowsTheNewStreamLive", () => {
  render(<MessagesTab topic="orders" />);
  emit([message(0)]);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "earliest" } });
  emit([message(7)]);

  expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  expect(screen.queryByRole("row", { name: /key-0/ })).not.toBeInTheDocument();
  expect(screen.getByRole("row", { name: /key-7/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /new message/ })).not.toBeInTheDocument();
});

it("pauseThenReconnectStartsAFreshTable", () => {
  render(<MessagesTab topic="orders" />);
  emit([message(0)]);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  act(() => FakeEventSource.latest().emit("failed", { detail: "boom" }));

  fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));

  expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  expect(screen.queryByRole("row", { name: /key-0/ })).not.toBeInTheDocument();
  emit([message(5)]);
  expect(screen.getByRole("row", { name: /key-5/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /new message/ })).not.toBeInTheDocument();
});

it("anEmptyOffsetIsFlaggedAndKeepsTheCurrentStream", () => {
  render(<MessagesTab topic="orders" />);

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "offset" } });
  const offset = screen.getByLabelText("Offset");
  fireEvent.blur(offset);

  expect(offset).toHaveAttribute("aria-invalid", "true");
  expect(offset).toHaveAccessibleDescription("Enter an offset of 0 or more to start from it.");
  expect(FakeEventSource.latest().url).toContain("start=latest");
  fireEvent.change(offset, { target: { value: "3" } });
  expect(offset).toHaveAttribute("aria-invalid", "false");
});

it("anEmptyTimeIsFlagged", () => {
  render(<MessagesTab topic="orders" />);

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "timestamp" } });
  fireEvent.blur(screen.getByLabelText("Time"));

  expect(screen.getByLabelText("Time")).toHaveAccessibleDescription("Choose a time to start from it.");
});

it("aNewlyChosenOffsetStartIsNotFlaggedBeforeTheUserCommits", () => {
  render(<MessagesTab topic="orders" />);

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "offset" } });

  const offset = screen.getByLabelText("Offset");
  expect(offset).toHaveAttribute("aria-invalid", "false");
  expect(offset).not.toHaveAccessibleDescription();
  expect(screen.queryByText("Enter an offset of 0 or more to start from it.")).not.toBeInTheDocument();
  fireEvent.keyDown(offset, { key: "Enter" });
  expect(offset).toHaveAttribute("aria-invalid", "true");
});

it("aStreamThatFailsStartsItsCauseWithTheKind", () => {
  render(<MessagesTab topic="orders" />);
  act(() =>
    FakeEventSource.latest().emit("failed", {
      type: "urn:stackemu:problem:service-not-ready",
      detail: "Kafka is not ready",
    }),
  );
  expect(screen.getByText("The service is not ready yet. Kafka is not ready")).toBeInTheDocument();
});

it("aStreamRefusedBeforeOpeningStartsItsCauseWithTheKind", async () => {
  server.use(
    http.get("*/api/v1/services/kafka/topics/orders/messages/stream", () =>
      problemResponse(404, "not-found", "Topic orders not found"),
    ),
  );
  render(<MessagesTab topic="orders" />);
  act(() => FakeEventSource.latest().onerror?.());
  await waitFor(() => expect(screen.getByText("Not found. Topic orders not found")).toBeInTheDocument());
});
