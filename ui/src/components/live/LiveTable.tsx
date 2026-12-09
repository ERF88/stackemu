// biome-ignore-all lint/a11y/useSemanticElements: virtualized rows are absolutely positioned, which a <table> cannot do; the ARIA table roles carry the structure
// biome-ignore-all lint/a11y/useFocusableInteractive: only the data rows are interactive; header cells and the scroller need no focus stop
import { useVirtualizer } from "@tanstack/react-virtual";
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
  empty: ReactNode;
}) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [announced, setAnnounced] = useState(0);
  const lastAnnounced = useRef(0);

  // while frozen the table keeps the rows it showed when it froze
  const following = !paused && atBottom;
  const [frozen, setFrozen] = useState<{ rows: T[]; received: number } | null>(null);
  if (following && frozen) setFrozen(null);
  if (!following && !frozen) setFrozen({ rows, received });
  const shown = frozen?.rows ?? rows;
  const fresh = frozen ? received - frozen.received : 0;

  const virtualizer = useVirtualizer({
    count: shown.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => rowKey(shown[index] as T),
    overscan: 8,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: the virtualizer is stable; the rows count is what moves the end
  useEffect(() => {
    if (following && shown.length > 0) virtualizer.scrollToIndex(shown.length - 1, { align: "end" });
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
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setAtBottom(true);
    onPausedChange(false);
    virtualizer.scrollToIndex(rows.length - 1, { align: "end", behavior: reduced ? "auto" : "smooth" });
  };

  const toggle = (key: string) =>
    setExpanded((open) => {
      const next = new Set(open);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const onKeyDown = (event: KeyboardEvent, key: string) => {
    if (renderDetail && event.key === "Enter" && event.target === event.currentTarget) toggle(key);
  };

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
        <div
          role="row"
          className="grid gap-3 border-b bg-surface px-3 py-2 font-medium text-text-muted text-xs"
          style={grid}
        >
          {columns.map((column) => (
            <div key={column.id} role="columnheader">
              {column.header}
            </div>
          ))}
        </div>
        <div
          ref={scroller}
          role="rowgroup"
          className="min-h-0 flex-1 overflow-auto"
          onScroll={(event) => {
            const el = event.currentTarget;
            setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_SLACK);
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
                  <div
                    role="row"
                    aria-rowindex={item.index + 2}
                    aria-expanded={renderDetail ? open : undefined}
                    tabIndex={0}
                    className="grid cursor-pointer gap-3 px-3 py-2 text-sm hover:bg-surface-muted focus-visible:outline-2"
                    style={grid}
                    onClick={renderDetail ? () => toggle(key) : undefined}
                    onKeyDown={(event) => onKeyDown(event, key)}
                  >
                    {columns.map((column) => (
                      <div key={column.id} role="gridcell" className="min-w-0 truncate">
                        {column.cell(row)}
                      </div>
                    ))}
                  </div>
                  {renderDetail && open && (
                    <div className="bg-surface-muted px-3 py-2 text-sm">{renderDetail(row)}</div>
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
