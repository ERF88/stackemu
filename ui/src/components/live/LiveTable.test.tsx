import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LiveTable } from "./LiveTable";

type Row = { id: string; text: string };
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: `m${i}`, text: `message ${i}` }));
const columns = [{ id: "text", header: "Message", cell: (row: Row) => row.text }];

const table = (rows: Row[], extra: Partial<Parameters<typeof LiveTable<Row>>[0]> = {}) => (
  <LiveTable<Row>
    rows={rows}
    received={rows.length}
    rowKey={(row) => row.id}
    columns={columns}
    paused={false}
    onPausedChange={() => {}}
    label="Messages"
    empty={<p>Nothing yet</p>}
    {...extra}
  />
);

// jsdom has no layout: give the scroller a 400px viewport and a scrollTo that moves it
const scrollTo = vi.fn(function (this: HTMLElement, options: ScrollToOptions) {
  this.scrollTop = options.top ?? 0;
  this.dispatchEvent(new Event("scroll"));
});
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(100_000);
  HTMLElement.prototype.scrollTo = scrollTo as typeof HTMLElement.prototype.scrollTo;
});
afterEach(() => {
  vi.restoreAllMocks();
  scrollTo.mockClear();
});

it("shows the empty state without rows", () => {
  render(table([]));
  expect(screen.getByText("Nothing yet")).toBeInTheDocument();
});

it("followsNewRowsAtTheBottom", () => {
  const { rerender } = render(table(makeRows(100)));
  expect(screen.getByText("message 99")).toBeInTheDocument();

  rerender(table(makeRows(101)));

  expect(screen.getByText("message 100")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /new message/ })).not.toBeInTheDocument();
});

it("pausingKeepsTheRowsAndCountsNewOnes", () => {
  const onPausedChange = vi.fn();
  const { rerender } = render(table(makeRows(100)));

  rerender(table(makeRows(100), { paused: true, onPausedChange }));
  rerender(table(makeRows(103), { paused: true, received: 103, onPausedChange }));

  expect(screen.getByText("message 99")).toBeInTheDocument();
  expect(screen.queryByText("message 102")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "3 new messages" }));
  expect(onPausedChange).toHaveBeenCalledWith(false);
});

it("expandsARowWithEnter", () => {
  render(table(makeRows(3), { renderDetail: (row) => <p>detail of {row.id}</p> }));

  const row = screen.getByRole("row", { name: /message 1/ });
  expect(row).toHaveAttribute("aria-expanded", "false");
  fireEvent.keyDown(row, { key: "Enter" });

  expect(row).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByText("detail of m1")).toBeInTheDocument();
  fireEvent.click(row);
  expect(screen.queryByText("detail of m1")).not.toBeInTheDocument();
});
