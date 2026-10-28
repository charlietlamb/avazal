import type { BlockProps } from "./block-props";
import { CartesianChart } from "./cartesian-chart";
import { PieChart } from "./pie-chart";
export function ChartBlock({ block }: BlockProps<"chart">) {
  return (
    <figure className="min-w-0" data-rich-chart="">
      <figcaption className="mb-3 font-medium text-sm leading-5">
        {block.title}
      </figcaption>
      {block.chart.type === "pie" ? (
        <PieChart chart={block.chart} />
      ) : (
        <CartesianChart chart={block.chart} />
      )}
    </figure>
  );
}
