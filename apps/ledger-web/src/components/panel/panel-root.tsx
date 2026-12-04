import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelRoot({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "flex min-w-0 grow basis-0 flex-col overflow-clip rounded-panel bg-panel shadow-[inset_0_0_0_0.5px_var(--color-border)]",
        className
      )}
      {...props}
    />
  );
}
