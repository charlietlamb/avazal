import { expect, test } from "bun:test";
import type { AppChart } from "@/chat/app-content/app-content";
import { chartGeometry } from "@/chat/app-content/chart-geometry";

const chart = (
  categories: readonly string[],
  series: Extract<AppChart, { type: "bar" | "line" | "area" }>["series"]
) =>
  ({
    type: "bar",
    series,
    axis_config: { categories },
  }) as const;

test("the value axis always spans zero and places min, middle and max ticks", () => {
  const geometry = chartGeometry(
    chart(
      ["Mon", "Tue"],
      [
        {
          name: "Signups",
          data: [
            { label: "Mon", value: 40 },
            { label: "Tue", value: -10 },
          ],
        },
      ]
    ),
    280
  );
  expect(geometry.ticks).toEqual([
    { value: -10, y: 190 },
    { value: 15, y: 110 },
    { value: 40, y: 30 },
  ]);
  const [mon, tue] = geometry.series[0]?.points ?? [];
  expect(mon).toMatchObject({ x: 100, y: 30 });
  expect(tue).toMatchObject({ x: 200, y: 190 });
  expect(mon?.bar).toEqual({ height: 128, x: 65, y: 30 });
  expect(tue?.bar).toEqual({ height: 32, x: 165, y: 158 });
  expect(geometry.barWidth).toBe(70);
  expect(geometry.series[0]?.path).toBe("M100,30 L200,190");
  expect(geometry.series[0]?.area).toBe("M100,30 L200,190 L200,158 L100,158 Z");
});

test("a series missing a category skips it, and an empty series has no area", () => {
  const geometry = chartGeometry(
    chart(
      ["Mon", "Tue", "Wed"],
      [
        {
          name: "Churn",
          data: [
            { label: "Mon", value: 1 },
            { label: "Wed", value: 1 },
          ],
        },
        { name: "Empty", data: [] },
      ]
    ),
    380
  );
  expect(geometry.series[0]?.points.map((point) => point.label)).toEqual([
    "Mon",
    "Wed",
  ]);
  expect(geometry.series[1]).toMatchObject({ area: null, path: "" });
});

test("category labels thin out to fit and long ones are cut", () => {
  const categories = [
    "Wednesday afternoon",
    ...Array.from({ length: 11 }, (_, index) => `D${index}`),
  ];
  const geometry = chartGeometry(chart(categories, []), 300);
  expect(geometry.labels.map((label) => label.text)).toEqual([
    "Wednesday…",
    "D2",
    "D5",
    "D8",
  ]);
});
