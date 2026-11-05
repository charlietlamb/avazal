import { cn } from "@avazal/ui/lib/utils";

const BARS = [
  { x: 2, y: 10, height: 4 },
  { x: 6.5, y: 6.5, height: 7.5 },
  { x: 11, y: 3, height: 11 },
] as const;

export function PriorityBars({
  done = false,
  level,
}: {
  readonly done?: boolean;
  readonly level: number;
}) {
  const on = done ? "fill-ink-faint" : "fill-ink-secondary";
  return (
    <svg aria-hidden="true" className="size-3.25 shrink-0" viewBox="0 0 16 16">
      {BARS.map((bar, index) => (
        <rect
          className={cn(index < level ? on : "fill-ink-ghost")}
          height={bar.height}
          key={bar.x}
          rx={1}
          width={3}
          x={bar.x}
          y={bar.y}
        />
      ))}
    </svg>
  );
}
