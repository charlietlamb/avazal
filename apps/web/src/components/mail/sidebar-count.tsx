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
        "flex h-4 min-w-[18px] shrink-0 items-center justify-center rounded-[4px] bg-selected px-[5px] text-[11px] tabular-nums leading-[14px]",
        strong ? "font-semibold text-ink" : "text-ink-muted"
      )}
    >
      {count}
    </span>
  );
}
