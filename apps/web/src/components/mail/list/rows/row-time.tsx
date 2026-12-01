import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowTime({
  className,
  ...props
}: ComponentProps<typeof List.Meta>) {
  return (
    <List.Meta
      className={cn("w-15 text-ink-faint normal-nums", className)}
      {...props}
    />
  );
}
