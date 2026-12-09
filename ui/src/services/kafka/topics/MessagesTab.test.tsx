import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@/i18n";
import { FakeEventSource } from "@/test/event-source";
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
const emit = (messages: KafkaMessage[], omitted = 0) =>
  act(() => FakeEventSource.latest().emit("messages", { messages, omitted }));

// jsdom has no layout: give the table a viewport
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(100_000);
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options: ScrollToOptions) {
    this.scrollTop = options.top ?? 0;
    this.dispatchEvent(new Event("scroll"));
  } as typeof HTMLElement.prototype.scrollTo;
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

  expect(within(screen.getByRole("row", { name: /^1 0/ })).getByText("null")).toBeInTheDocument();
  expect(screen.getAllByText("tombstone")).toHaveLength(2);
  fireEvent.click(screen.getByRole("row", { name: /^1 0/ }));
  expect(screen.getByText("h")).toBeInTheDocument();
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
