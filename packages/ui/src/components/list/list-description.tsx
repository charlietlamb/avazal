import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListDescription({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn("truncate text-ink-faint text-xs leading-4", className)}
      {...props}
    />
  );
}
