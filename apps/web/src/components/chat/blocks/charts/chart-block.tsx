import type { BlockProps } from "@/components/chat/blocks/block-props";
import { CartesianChart } from "@/components/chat/blocks/charts/cartesian-chart";
import { PieChart } from "@/components/chat/blocks/charts/pie-chart";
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
