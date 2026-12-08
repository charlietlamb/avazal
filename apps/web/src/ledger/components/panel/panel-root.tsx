import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelRoot({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "flex min-w-0 flex-1 flex-col [--panel-inset:--spacing(5)] md:[--panel-inset:--spacing(10)]",
        className
      )}
      {...props}
    />
  );
}
