const counts = new Intl.NumberFormat("en-US");

export function MetricValue({ value }: { readonly value: number | null }) {
  return value === null ? (
    <span className="font-normal text-ink-muted text-label">Unavailable</span>
  ) : (
    counts.format(value)
  );
}
