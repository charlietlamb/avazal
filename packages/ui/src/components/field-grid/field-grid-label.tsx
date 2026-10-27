import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function FieldGridLabel({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn("font-medium text-ink-faint text-xs", className)}
      {...props}
    />
  );
}
