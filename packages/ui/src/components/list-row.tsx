import { UnreadDot } from "@avazal/ui/components/unread-dot";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export const LIST_ROW =
  "group/row relative flex h-9 shrink-0 items-center gap-2.5 rounded-md px-3 hover:bg-alpha-4 has-[[data-row-link]:focus-visible]:bg-alpha-4 data-selected:bg-alpha-4";

export function ListRow({
  className,
  selected = false,
  ...props
}: ComponentProps<"div"> & { readonly selected?: boolean }) {
  return (
    <div
      className={cn(LIST_ROW, className)}
      data-selected={selected ? "" : undefined}
      {...props}
    />
  );
}

export function RowMark({
  className,
  unread,
}: {
  readonly className?: string;
  readonly unread: boolean;
}) {
  return (
    <span className={cn("flex size-1.5 shrink-0", className)}>
      {unread ? <UnreadDot /> : null}
    </span>
  );
}

export function RowLane({
  align = "start",
  className,
  ...props
}: ComponentProps<"span"> & { readonly align?: "start" | "end" }) {
  return (
    <span
      className={cn(
        "flex min-w-0 shrink-0 items-center gap-1.5",
        align === "end" && "justify-end text-right",
        className
      )}
      {...props}
    />
  );
}

export function RowText({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1 truncate text-ink-muted text-label leading-4.5",
        className
      )}
      {...props}
    />
  );
}

export function RowMeta({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "shrink-0 truncate text-right text-ink-subtle text-xs tabular-nums leading-4",
        className
      )}
      {...props}
    />
  );
}

export function RowActions({
  always = false,
  className,
  ...props
}: ComponentProps<"span"> & { readonly always?: boolean }) {
  return (
    <span
      className={cn(
        "relative z-10 flex shrink-0 items-center justify-end gap-1.5",
        !always &&
          "opacity-0 pointer-coarse:opacity-100 focus-within:opacity-100 group-hover/row:opacity-100 group-has-[[data-row-link]:focus-visible]/row:opacity-100 group-data-selected/row:opacity-100",
        className
      )}
      {...props}
    />
  );
}
