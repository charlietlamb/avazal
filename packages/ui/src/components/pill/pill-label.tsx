import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PillLabel({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("min-w-0 truncate", className)} {...props} />;
}
