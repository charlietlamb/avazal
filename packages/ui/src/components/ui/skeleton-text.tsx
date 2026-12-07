import { cn } from "@avazal/ui/lib/utils";

const NO_BREAK_SPACE = "\u00a0";

export const skeletonWidth = (index: number, min: number, max: number) =>
  Math.round(min + ((index * 0.618 + 0.35) % 1) * (max - min));

export function SkeletonText({
  className,
  width,
}: {
  readonly className?: string;
  readonly width: number | string;
}) {
  return (
    <span
      className={cn("block shrink-0 skeleton-text", className)}
      style={{ width }}
    >
      {NO_BREAK_SPACE}
    </span>
  );
}
