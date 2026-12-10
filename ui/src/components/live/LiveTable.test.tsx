import "@/i18n";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeLayout } from "@/test/layout";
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

let scrollTo: ReturnType<typeof fakeLayout>;
beforeEach(() => {
  scrollTo = fakeLayout();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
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

it("keeps a single tab stop that the arrow keys, Home and End move", () => {
  render(table(makeRows(20), { renderDetail: () => null }));

  const stops = () => screen.getAllByRole("row").filter((row) => row.tabIndex === 0);
  expect(stops()).toHaveLength(1);
  const first = screen.getByRole("row", { name: /message 0$/ });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowDown" });

  const second = screen.getByRole("row", { name: /message 1$/ });
  expect(second).toHaveFocus();
  expect(stops()).toEqual([second]);
  fireEvent.keyDown(second, { key: "ArrowUp" });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: "End" });
  expect(screen.getByRole("row", { name: /message 19$/ })).toHaveFocus();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Home" });
  expect(screen.getByRole("row", { name: /message 0$/ })).toHaveFocus();
});

it("expands a row with Space", () => {
  render(table(makeRows(3), { renderDetail: (row) => <p>detail of {row.id}</p> }));

  fireEvent.keyDown(screen.getByRole("row", { name: /message 1$/ }), { key: " " });

  expect(screen.getByText("detail of m1")).toBeInTheDocument();
});

it("leaves rows without a detail inert", () => {
  render(table(makeRows(3)));

  const row = screen.getByRole("row", { name: /message 1$/ });
  expect(row).not.toHaveAttribute("aria-expanded");
  fireEvent.keyDown(row, { key: "Enter" });
  expect(row).not.toHaveAttribute("aria-expanded");
});

it("pausedWhileEmptyCountsArrivalsWithoutShowingThem", () => {
  const { rerender } = render(table([], { paused: true }));

  rerender(table(makeRows(3), { paused: true, received: 3 }));

  expect(screen.queryByText("message 0")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "3 new messages" })).toBeInTheDocument();
});

const scroller = () => screen.getByRole("rowgroup");
/** Lets the virtualizer finish its own scrolling, which jsdom never reports as landed. */
const settle = () => act(() => new Promise((done) => setTimeout(done, 100)));
const scrollUp = () => {
  const el = scroller();
  el.scrollTop = Math.max(0, el.scrollTop - 1000);
  fireEvent.scroll(el);
};

it("scrollingUpFreezesTheRowsAndCountsNewOnes", async () => {
  const { rerender } = render(table(makeRows(100)));

  await settle();
  scrollUp();
  rerender(table(makeRows(102)));

  expect(screen.queryByText("message 101")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "2 new messages" })).toBeInTheDocument();
});

it("keepsCountingPastTheCapWhileFrozen", async () => {
  const rolled = (from: number) => makeRows(from + 1000).slice(from);
  const { rerender } = render(table(rolled(0), { received: 1000 }));
  await settle();
  scrollUp();

  rerender(table(rolled(3), { received: 1003 }));

  expect(screen.getByRole("button", { name: "3 new messages" })).toBeInTheDocument();
  expect(screen.queryByText("message 1002")).not.toBeInTheDocument();
});

/** A table whose pause is held in state, as a page holds it. */
function Paused({ rows, received = rows.length }: { rows: Row[]; received?: number }) {
  const [paused, setPaused] = useState(true);
  return table(rows, { received, paused, onPausedChange: setPaused });
}

const reducedMotion = (reduce: boolean) =>
  vi
    .spyOn(window, "matchMedia")
    .mockImplementation(
      (query) => ({ matches: reduce && query.includes("reduce"), media: query }) as MediaQueryList,
    );

it("resumeShowsTheNewRowsAndGlidesToThem", () => {
  reducedMotion(false);
  const { rerender } = render(<Paused rows={makeRows(100)} />);
  rerender(<Paused rows={makeRows(103)} />);
  scrollTo.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "3 new messages" }));

  expect(screen.getByText("message 102")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /new message/ })).not.toBeInTheDocument();
  expect(scrollTo.mock.calls.at(-1)?.[0]).toMatchObject({ behavior: "smooth" });
});

it("resumeJumpsWithReducedMotion", () => {
  reducedMotion(true);
  const { rerender } = render(<Paused rows={makeRows(100)} />);
  rerender(<Paused rows={makeRows(103)} />);
  scrollTo.mockClear();

  fireEvent.click(screen.getByRole("button", { name: "3 new messages" }));

  expect(scrollTo).toHaveBeenCalled();
  expect(scrollTo.mock.calls.every(([options]) => (options as ScrollToOptions).behavior !== "smooth")).toBe(
    true,
  );
});

it("announcesNewRowsAtMostEveryTwoSeconds", () => {
  vi.useFakeTimers();
  const status = () => screen.getByRole("status");
  const { rerender } = render(table(makeRows(10), { paused: true }));

  rerender(table(makeRows(11), { paused: true }));
  act(() => vi.advanceTimersByTime(0));
  expect(status()).toHaveTextContent("1 new message");

  rerender(table(makeRows(13), { paused: true }));
  act(() => vi.advanceTimersByTime(1999));
  expect(status()).toHaveTextContent("1 new message");
  act(() => vi.advanceTimersByTime(1));
  expect(status()).toHaveTextContent("3 new messages");
});

it("theTabStopStaysOnItsRowWhenOlderRowsRollOff", () => {
  const { rerender } = render(<Paused rows={makeRows(20)} />);
  screen.getByRole("row", { name: /message 0$/ }).focus();
  for (let i = 0; i < 5; i++) fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowDown" });
  rerender(<Paused rows={makeRows(21).slice(1)} received={21} />);

  fireEvent.click(screen.getByRole("button", { name: "1 new message" }));

  expect(screen.getByRole("row", { name: /message 5$/ })).toHaveAttribute("tabindex", "0");
});

it("keepsTheTabStopRowRenderedWhenScrolledAway", () => {
  render(table(makeRows(500)));

  expect(screen.getByText("message 499")).toBeInTheDocument();
  expect(screen.queryByText("message 250")).not.toBeInTheDocument();
  expect(screen.getByRole("row", { name: /message 0$/ })).toHaveAttribute("tabindex", "0");
});

it("aGlideDownToTheEndDoesNotFreezeAgain", async () => {
  const { rerender } = render(table(makeRows(100)));
  await settle();
  scrollUp();
  rerender(table(makeRows(103)));
  scrollTo.mockImplementation(() => {}); // the glide is under way: it has not landed yet

  fireEvent.click(screen.getByRole("button", { name: "3 new messages" }));
  const el = scroller();
  el.scrollTop += 400;
  fireEvent.scroll(el);
  rerender(table(makeRows(104)));

  expect(screen.getByText("message 103")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /new message/ })).not.toBeInTheDocument();
});
