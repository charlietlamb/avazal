import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowFaceName({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "w-37.5 shrink-0 truncate text-label leading-4.5 tracking-control",
        className
      )}
      {...props}
    />
  );
}
