import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowTime({
  className,
  ...props
}: ComponentProps<typeof List.Meta>) {
  return (
    <List.Meta
      className={cn(
        "min-w-15 shrink-0 whitespace-nowrap text-right text-ink-faint normal-nums",
        className
      )}
      {...props}
    />
  );
}
