import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export const VIEW_TAB =
  "flex h-6.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.25 font-medium text-label leading-4 outline-none hover:text-ink-secondary focus-visible:inset-ring focus-visible:inset-ring-ink-muted";

export function ViewTabCount({ count }: { readonly count: number | null }) {
  return (
    <span className="min-w-[1ch] font-normal text-ink-faint text-xs tabular-nums leading-4">
      {count ?? ""}
    </span>
  );
}

export function ViewTabButton({
  className,
  selected,
  ...props
}: ComponentProps<"button"> & { readonly selected: boolean }) {
  return (
    <button
      aria-selected={selected}
      className={cn(
        VIEW_TAB,
        selected ? "bg-chip text-ink" : "text-ink-muted",
        className
      )}
      role="tab"
      tabIndex={selected ? 0 : -1}
      type="button"
      {...props}
    />
  );
}
