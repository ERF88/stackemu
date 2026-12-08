/** One headline number with its label and an optional hint. */
export function MetricCard({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4">
      <span className="text-text-muted text-xs">{label}</span>
      <span className="font-semibold text-xl tabular-nums">{value}</span>
      {hint && <span className="text-text-muted text-xs">{hint}</span>}
    </div>
  );
}
