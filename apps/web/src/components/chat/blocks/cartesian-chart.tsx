import { observeResize } from "@avazal/ui/lib/observe-resize";
import { useCallback, useState } from "react";
import type { AppChart } from "@/chat/app-content/app-content";

const INK = ["var(--ink-secondary)", "var(--ink-muted)", "var(--ink-faint)"];
export function CartesianChart({
  chart,
}: {
  readonly chart: Exclude<AppChart, { type: "pie" }>;
}) {
  const [width, setWidth] = useState(600);
  const measure = useCallback((node: HTMLDivElement | null) => {
    if (!node) {
      return;
    }
    const update = () => setWidth(Math.max(200, node.clientWidth));
    update();
    return observeResize([node], update);
  }, []);
  const [detail, setDetail] = useState<string | null>(null);
  const values = chart.series.flatMap((series) =>
    series.data.map((point) => point.value)
  );
  const min = Math.min(0, ...values),
    max = Math.max(1, ...values);
  const categories = chart.axis_config.categories;
  const x = (index: number) =>
    50 + ((index + 0.5) * (width - 80)) / Math.max(1, categories.length);
  const y = (value: number) => 190 - ((value - min) / (max - min)) * 160;
  return (
    <div className="min-w-0" ref={measure}>
      <svg
        aria-label={`${chart.type} chart. ${chart.axis_config.y_label ?? "Values"}`}
        className="w-full overflow-visible text-ink-muted"
        viewBox={`0 0 ${width} 230`}
      >
        <title>{`${chart.axis_config.y_label ?? "Values"} by ${chart.axis_config.x_label ?? "category"}`}</title>
        {[min, (min + max) / 2, max].map((value) => (
          <g key={value}>
            <line
              stroke="var(--border-subtle)"
              x1="48"
              x2={width - 30}
              y1={y(value)}
              y2={y(value)}
            />
            <text
              fill="currentColor"
              fontSize="11"
              textAnchor="end"
              x="40"
              y={y(value) + 4}
            >
              {Intl.NumberFormat(undefined, { notation: "compact" }).format(
                value
              )}
            </text>
          </g>
        ))}
        {chart.series.map((series, seriesIndex) => {
          const points = categories.flatMap((label, index) => {
            const point = series.data.find((item) => item.label === label);
            return point ? [{ ...point, x: x(index), y: y(point.value) }] : [];
          });
          const path = points
            .map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`)
            .join(" ");
          const color = INK[seriesIndex % INK.length];
          const first = points[0],
            last = points.at(-1);
          return (
            <g key={series.name}>
              {chart.type === "area" && first && last ? (
                <path
                  d={`${path} L${last.x},${y(0)} L${first.x},${y(0)} Z`}
                  fill={color}
                  fillOpacity="0.12"
                />
              ) : null}
              {chart.type === "bar" ? null : (
                <path d={path} fill="none" stroke={color} strokeWidth="1.75" />
              )}
              {points.map((point) => {
                const label = `${point.label} · ${series.name}: ${point.value.toLocaleString()}`;
                const barWidth = Math.max(
                  1,
                  ((width - 80) * 0.7) /
                    Math.max(1, categories.length) /
                    Math.max(1, chart.series.length)
                );
                return (
                  <g key={point.label}>
                    {chart.type === "bar" ? (
                      <rect
                        fill={color}
                        height={Math.abs(point.y - y(0))}
                        rx="2"
                        width={barWidth}
                        x={
                          point.x +
                          (seriesIndex - chart.series.length / 2) * barWidth
                        }
                        y={Math.min(point.y, y(0))}
                      />
                    ) : (
                      <circle cx={point.x} cy={point.y} fill={color} r="2.5" />
                    )}
                    {/* biome-ignore lint/a11y/useSemanticElements: SVG points cannot contain HTML buttons. */}
                    <circle
                      aria-label={label}
                      className="cursor-default outline-none focus:fill-brand-text"
                      cx={point.x}
                      cy={point.y}
                      fill="transparent"
                      onBlur={() => setDetail(null)}
                      onClick={() => setDetail(label)}
                      onFocus={() => setDetail(label)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setDetail(label);
                        }
                      }}
                      onMouseEnter={() => setDetail(label)}
                      onMouseLeave={() => setDetail(null)}
                      r="8"
                      role="button"
                      tabIndex={0}
                    >
                      <title>{label}</title>
                    </circle>
                  </g>
                );
              })}
            </g>
          );
        })}
        {categories.map((label, index) =>
          index % Math.max(1, Math.ceil(categories.length / (width / 60))) ===
          0 ? (
            <text
              fill="currentColor"
              fontSize="11"
              key={label}
              textAnchor="middle"
              x={x(index)}
              y="212"
            >
              {label.length > 10 ? `${label.slice(0, 9)}…` : label}
            </text>
          ) : null
        )}
      </svg>
      <div className="flex flex-wrap items-center gap-3 text-ink-muted text-xs">
        {chart.series.map((series, index) => (
          <span className="flex items-center gap-1.5" key={series.name}>
            <span
              className="size-1.5 rounded-full"
              style={{ background: INK[index % INK.length] }}
            />
            {series.name}
          </span>
        ))}
      </div>
      <p
        aria-live="polite"
        className="mt-2 min-h-4 text-ink-muted text-xs tabular-nums"
      >
        {detail ??
          [chart.axis_config.x_label, chart.axis_config.y_label]
            .filter(Boolean)
            .join(" · ")}
      </p>
    </div>
  );
}
