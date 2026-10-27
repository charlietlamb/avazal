import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ListMark({ className, ...props }: ComponentProps<"span">) {
  return (
    <span className={cn("flex size-1.5 shrink-0", className)} {...props} />
  );
}
