import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RowFaceName({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("w-40 shrink-0 truncate text-label leading-4", className)}
      {...props}
    />
  );
}
