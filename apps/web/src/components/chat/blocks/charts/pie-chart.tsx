import type { AppChart } from "@/chat/app-content/app-content";
export function PieChart({
  chart,
}: {
  readonly chart: Extract<AppChart, { type: "pie" }>;
}) {
  const total = chart.segments.reduce(
    (sum, segment) => sum + Math.max(0, segment.value),
    0
  );
  let offset = 0;
  const slices: {
    segment: (typeof chart.segments)[number];
    size: number;
    start: number;
  }[] = [];
  for (const segment of chart.segments) {
    const size = total > 0 ? (Math.max(0, segment.value) / total) * 100 : 0;
    slices.push({ segment, size, start: offset });
    offset += size;
  }
  return (
    <div className="flex flex-wrap items-center gap-6">
      <svg
        aria-label="Distribution"
        className="size-36 shrink-0 -rotate-90"
        role="img"
        viewBox="0 0 100 100"
      >
        <title>Distribution</title>
        {slices.map(({ segment, size, start }, index) => (
          <circle
            cx="50"
            cy="50"
            fill="none"
            key={segment.label}
            pathLength="100"
            r="38"
            stroke="var(--ink-secondary)"
            strokeDasharray={`${size} ${100 - size}`}
            strokeDashoffset={-start}
            strokeOpacity={Math.max(0.18, 1 - index * 0.12)}
            strokeWidth="18"
          >
            <title>{`${segment.label}: ${segment.value.toLocaleString()} (${Math.round(size)}%)`}</title>
          </circle>
        ))}
      </svg>
      <dl className="flex min-w-40 flex-1 flex-col gap-2 text-label">
        {chart.segments.map((segment) => (
          <div className="flex justify-between gap-4" key={segment.label}>
            <dt className="text-ink-secondary">{segment.label}</dt>
            <dd className="text-ink-muted tabular-nums">
              {segment.value.toLocaleString()} ·{" "}
              {total ? Math.round((segment.value / total) * 100) : 0}%
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
