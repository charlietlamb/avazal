import type { AppChart } from "@/chat/app-content/app-content";

type CartesianChart = Exclude<AppChart, { type: "pie" }>;

const PLOT_LEFT = 50;
const PLOT_INSET = 80;
const PLOT_BOTTOM = 190;
const PLOT_HEIGHT = 160;
const BAR_SHARE = 0.7;
const LABEL_SPACING = 60;
const LABEL_MAX = 10;

export const chartGeometry = (chart: CartesianChart, width: number) => {
  const values = chart.series.flatMap((series) =>
    series.data.map((point) => point.value)
  );
  const min = Math.min(0, ...values);
  const max = Math.max(1, ...values);
  const categories = chart.axis_config.categories;
  const slots = Math.max(1, categories.length);
  const x = (index: number) =>
    PLOT_LEFT + ((index + 0.5) * (width - PLOT_INSET)) / slots;
  const y = (value: number) =>
    PLOT_BOTTOM - ((value - min) / (max - min)) * PLOT_HEIGHT;
  const zero = y(0);
  const barWidth = Math.max(
    1,
    ((width - PLOT_INSET) * BAR_SHARE) /
      slots /
      Math.max(1, chart.series.length)
  );
  const labelEvery = Math.max(
    1,
    Math.ceil(categories.length / (width / LABEL_SPACING))
  );
  return {
    barWidth,
    ticks: [min, (min + max) / 2, max].map((value) => ({ value, y: y(value) })),
    labels: categories.flatMap((label, index) =>
      index % labelEvery === 0
        ? [
            {
              key: label,
              text:
                label.length > LABEL_MAX
                  ? `${label.slice(0, LABEL_MAX - 1)}…`
                  : label,
              x: x(index),
            },
          ]
        : []
    ),
    series: chart.series.map((series, seriesIndex) => {
      const points = categories.flatMap((label, index) => {
        const point = series.data.find((item) => item.label === label);
        if (!point) {
          return [];
        }
        const pointX = x(index);
        const pointY = y(point.value);
        return [
          {
            label: point.label,
            value: point.value,
            x: pointX,
            y: pointY,
            bar: {
              height: Math.abs(pointY - zero),
              x: pointX + (seriesIndex - chart.series.length / 2) * barWidth,
              y: Math.min(pointY, zero),
            },
          },
        ];
      });
      const path = points
        .map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`)
        .join(" ");
      const first = points[0];
      const last = points.at(-1);
      return {
        name: series.name,
        path,
        area:
          first && last
            ? `${path} L${last.x},${zero} L${first.x},${zero} Z`
            : null,
        points,
      };
    }),
  };
};
