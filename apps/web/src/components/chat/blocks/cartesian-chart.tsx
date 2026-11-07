import { observeResize } from "@avazal/ui/lib/state/observe-resize";
import { useCallback, useState } from "react";
import type { AppChart } from "@/chat/app-content/app-content";
import { chartGeometry } from "@/chat/app-content/chart-geometry";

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
  const geometry = chartGeometry(chart, width);
  return (
    <div className="min-w-0" ref={measure}>
      <svg
        aria-label={`${chart.type} chart. ${chart.axis_config.y_label ?? "Values"}`}
        className="w-full overflow-visible text-ink-muted"
        viewBox={`0 0 ${width} 230`}
      >
        <title>{`${chart.axis_config.y_label ?? "Values"} by ${chart.axis_config.x_label ?? "category"}`}</title>
        {geometry.ticks.map(({ value, y }) => (
          <g key={value}>
            <line
              stroke="var(--border-subtle)"
              x1="48"
              x2={width - 30}
              y1={y}
              y2={y}
            />
            <text
              fill="currentColor"
              fontSize="11"
              textAnchor="end"
              x="40"
              y={y + 4}
            >
              {Intl.NumberFormat(undefined, { notation: "compact" }).format(
                value
              )}
            </text>
          </g>
        ))}
        {geometry.series.map((series, seriesIndex) => {
          const color = INK[seriesIndex % INK.length];
          return (
            <g key={series.name}>
              {chart.type === "area" && series.area !== null ? (
                <path d={series.area} fill={color} fillOpacity="0.12" />
              ) : null}
              {chart.type === "bar" ? null : (
                <path
                  d={series.path}
                  fill="none"
                  stroke={color}
                  strokeWidth="1.75"
                />
              )}
              {series.points.map((point) => {
                const label = `${point.label} · ${series.name}: ${point.value.toLocaleString()}`;
                return (
                  <g key={point.label}>
                    {chart.type === "bar" ? (
                      <rect
                        fill={color}
                        height={point.bar.height}
                        rx="2"
                        width={geometry.barWidth}
                        x={point.bar.x}
                        y={point.bar.y}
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
        {geometry.labels.map((label) => (
          <text
            fill="currentColor"
            fontSize="11"
            key={label.key}
            textAnchor="middle"
            x={label.x}
            y="212"
          >
            {label.text}
          </text>
        ))}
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
