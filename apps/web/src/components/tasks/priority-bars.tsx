import { cn } from "@avazal/ui/lib/utils";

const BARS = [
  { x: 1, y: 7, height: 4 },
  { x: 4.75, y: 4, height: 7 },
  { x: 8.5, y: 1, height: 10 },
] as const;

export function PriorityBars({
  done = false,
  level,
}: {
  readonly done?: boolean;
  readonly level: number;
}) {
  const on = done ? "fill-ink-faint" : "fill-ink-body";
  return (
    <svg aria-hidden="true" className="size-3 shrink-0" viewBox="0 0 12 12">
      {BARS.map((bar, index) => (
        <rect
          className={cn(index < level ? on : "fill-ink-ghost")}
          height={bar.height}
          key={bar.x}
          rx={0.75}
          width={2.5}
          x={bar.x}
          y={bar.y}
        />
      ))}
    </svg>
  );
}
