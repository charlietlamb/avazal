import { MetricValue } from "./metric-value";

export function MetricList({
  metrics,
}: {
  readonly metrics: readonly (readonly [string, number | null])[];
}) {
  return (
    <dl className="grid gap-5 sm:grid-cols-3">
      {metrics.map(([label, value]) => (
        <div className="border-border border-t pt-3" key={label}>
          <dt className="text-ink-muted text-label">{label}</dt>
          <dd className="mt-1 font-semibold text-heading text-ink tabular-nums">
            <MetricValue value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
