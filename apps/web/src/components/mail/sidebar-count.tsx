import { cn } from "@avazal/ui/lib/utils";

export function SidebarCount({
  count,
  strong = false,
}: {
  readonly count: number;
  readonly strong?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex h-4 min-w-4.5 shrink-0 items-center justify-center rounded-tile bg-selected px-1.25 text-2xs tabular-nums leading-3.5",
        strong ? "font-semibold text-ink" : "text-ink-muted"
      )}
    >
      {count}
    </span>
  );
}
