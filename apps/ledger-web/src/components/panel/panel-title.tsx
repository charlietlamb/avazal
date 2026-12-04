import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelTitle({ className, ...props }: ComponentProps<"h1">) {
  return (
    <h1
      className={cn("font-medium text-ink text-sm/5", className)}
      {...props}
    />
  );
}
