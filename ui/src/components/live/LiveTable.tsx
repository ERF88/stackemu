import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";

type Column<T> = { id: string; header: string; cell: (row: T) => ReactNode; width?: string };

const ROW_HEIGHT = 36;
const BOTTOM_SLACK = 8;
const ANNOUNCE_EVERY_MS = 2000;

/**
 * A virtualized table of rows that keep arriving, oldest first. It follows the newest row only while the view sits at
 * the bottom; scrolled up or `paused`, it keeps what it showed and offers a button for the rows that came after.
 * Give it a new `key` for a new source of rows, so a table frozen on the old one does not outlive it.
 */
export function LiveTable<T>({
  rows,
  received,
  rowKey,
  columns,
  paused,
  onPausedChange,
  label,
  renderDetail,
  rowClassName,
  empty,
}: {
  rows: T[];
  received: number;
  rowKey: (row: T) => string;
  columns: Column<T>[];
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  label: string;
  renderDetail?: (row: T) => ReactNode;
  /** Extra classes for a row, e.g. a tint that marks it. */
  rowClassName?: (row: T) => string | undefined;
  empty: ReactNode;
}) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [announced, setAnnounced] = useState(0);
  const lastAnnounced = useRef(0);
  // roving tabindex: one row, by key so it survives rows rolling off, is the tab stop, and arrow keys move it
  const [active, setActive] = useState<string>();
  const focusActive = useRef(false);

  // while frozen the table keeps the rows it showed when it froze
  const following = !paused && atBottom;
  const [frozen, setFrozen] = useState<{ rows: T[]; received: number } | null>(null);
  if (following && frozen) setFrozen(null);
  if (!following && !frozen) setFrozen({ rows, received });
  const shown = frozen?.rows ?? rows;
  const fresh = frozen ? received - frozen.received : 0;

  const kept = active === undefined ? -1 : shown.findIndex((row) => rowKey(row) === active);
  const current = kept >= 0 ? kept : shown.length > 0 ? 0 : -1;
  // set by resume: the next follow glides to the end instead of jumping
  const glide = useRef(false);
  const lastTop = useRef(0);
  const virtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rowKey(shown[index] as T),
    overscan: 8,
    // the row holding the tab stop stays rendered, so the grid never loses it while scrolling
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      return indexes.includes(current) || current < 0 || current >= shown.length
        ? indexes
        : [...indexes, current].sort((a, b) => a - b);
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: the virtualizer is stable; the rows count is what moves the end
  useEffect(() => {
    if (following && shown.length > 0)
      virtualizer.scrollToIndex(shown.length - 1, {
        align: "end",
        behavior: glide.current ? "smooth" : "auto",
      });
    glide.current = false;
  }, [following, shown.length]);

  // a polite announcement of the count of new rows, at most once every 2 s
  useEffect(() => {
    const wait = Math.max(0, lastAnnounced.current + ANNOUNCE_EVERY_MS - Date.now());
    const timer = setTimeout(
      () => {
        lastAnnounced.current = Date.now();
        setAnnounced(fresh);
      },
      fresh === 0 ? 0 : wait,
    );
    return () => clearTimeout(timer);
  }, [fresh]);

  const resume = () => {
    glide.current = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setAtBottom(true);
    onPausedChange(false);
  };

  const toggle = (key: string) =>
    setExpanded((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const move = (index: number) => {
    const next = Math.max(0, Math.min(shown.length - 1, index));
    focusActive.current = true;
    setActive(rowKey(shown[next] as T));
    virtualizer.scrollToIndex(next);
  };
  const onKeyDown = (event: KeyboardEvent, index: number, key: string) => {
    if (event.target !== event.currentTarget) return;
    const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: shown.length - 1 }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      move(target);
    } else if (renderDetail && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      toggle(key);
    }
  };
  // once the row that took the tab stop is rendered, it gets the focus
  useEffect(() => {
    if (!focusActive.current) return;
    const row = scroller.current?.querySelector<HTMLElement>(`[data-row="${current}"]`);
    if (row) {
      row.focus();
      focusActive.current = false;
    }
  });

  if (rows.length === 0 && !frozen) return <>{empty}</>;

  const grid = { gridTemplateColumns: columns.map((column) => column.width ?? "minmax(0, 1fr)").join(" ") };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col rounded-lg border border-border">
      <div
        role="treegrid"
        aria-label={label}
        aria-rowcount={shown.length + 1}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do */}
        {/* biome-ignore lint/a11y/useFocusableInteractive: only the data rows hold the roving tab stop */}
        <div
          role="row"
          className="grid gap-3 border-b bg-surface px-3 py-2 font-medium text-text-muted text-xs"
          style={grid}
        >
          {columns.map((column) => (
            // biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do
            // biome-ignore lint/a11y/useFocusableInteractive: only the data rows hold the roving tab stop
            <div key={column.id} role="columnheader">
              {column.header}
            </div>
          ))}
        </div>
        {/* biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do */}
        <div
          ref={scroller}
          role="rowgroup"
          className="min-h-0 flex-1 overflow-auto"
          onScroll={(event) => {
            const el = event.currentTarget;
            const end = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK;
            // only a move up leaves the end: a glide down to it, or rows growing under it, never does
            if (end || el.scrollTop < lastTop.current) setAtBottom(end);
            lastTop.current = el.scrollTop;
          }}
        >
          <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map((item) => {
              const row = shown[item.index] as T;
              const key = rowKey(row);
              const open = expanded.has(key);
              return (
                <div
                  key={item.key}
                  data-index={item.index}
                  ref={virtualizer.measureElement}
                  className="absolute top-0 left-0 w-full border-b"
                  style={{ transform: `translateY(${item.start}px)` }}
                >
                  {/* biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do */}
                  <div
                    role="row"
                    data-row={item.index}
                    aria-rowindex={item.index + 2}
                    aria-expanded={renderDetail ? open : undefined}
                    tabIndex={item.index === current ? 0 : -1}
                    className={`grid gap-3 px-3 py-2 text-sm focus-visible:outline-2 ${renderDetail ? "cursor-pointer hover:bg-surface-muted" : ""} ${rowClassName?.(row) ?? ""}`}
                    style={grid}
                    onClick={renderDetail ? () => toggle(key) : undefined}
                    onKeyDown={(event) => onKeyDown(event, item.index, key)}
                  >
                    {columns.map((column) => (
                      // biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do
                      // biome-ignore lint/a11y/useFocusableInteractive: only the data rows hold the roving tab stop
                      <div key={column.id} role="gridcell" className="min-w-0 truncate">
                        {column.cell(row)}
                      </div>
                    ))}
                  </div>
                  {renderDetail && open && (
                    // biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do
                    // biome-ignore lint/a11y/useFocusableInteractive: only the data rows hold the roving tab stop
                    <div role="row">
                      {/* biome-ignore lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do */}
                      {/* biome-ignore lint/a11y/useFocusableInteractive: only the data rows hold the roving tab stop */}
                      <div
                        role="gridcell"
                        aria-colspan={columns.length}
                        className="bg-surface-muted px-3 py-2 text-sm"
                      >
                        {renderDetail(row)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {frozen && fresh > 0 && (
        <Button size="sm" className="absolute right-3 bottom-3 shadow-md" onClick={resume}>
          {t("live.newMessages", { count: fresh })}
        </Button>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {announced > 0 ? t("live.newMessages", { count: announced }) : ""}
      </p>
    </div>
  );
}
