import { Sparkline } from "./Sparkline";

/** One headline number with its label, an optional hint and, from two points on, a trend line. */
export function MetricCard({
  label,
  value,
  hint,
  points,
}: {
  label: string;
  value: number | string;
  hint?: string;
  points?: number[];
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4">
      <span className="text-text-muted text-xs">{label}</span>
      <span className="font-semibold text-xl tabular-nums">{value}</span>
      {hint && <span className="text-text-muted text-xs">{hint}</span>}
      {points && points.length >= 2 && <Sparkline points={points} />}
    </div>
  );
}
