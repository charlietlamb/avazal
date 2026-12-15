import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useEventRow } from "@/ledger/features/event/use-event-row";

export function EventRowButton({
  className,
  ids,
  onClick,
  "aria-expanded": expanded,
  ...props
}: Omit<ComponentProps<"button">, "type" | "ref" | "aria-current"> & {
  readonly ids: readonly string[];
}) {
  const row = useEventRow(ids);
  return (
    <button
      aria-current={expanded === undefined && row.selected ? true : undefined}
      aria-expanded={expanded}
      className={cn(className, row.className)}
      onClick={onClick ?? row.toggle}
      ref={row.ref}
      type="button"
      {...props}
    />
  );
}
