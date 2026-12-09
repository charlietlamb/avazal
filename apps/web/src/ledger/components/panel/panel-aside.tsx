import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelAside({ className, ...props }: ComponentProps<"aside">) {
  return (
    <aside
      className={cn(
        "flex w-75 shrink-0 flex-col px-6 py-7 shadow-[inset_0.5px_0_0_var(--color-border-subtle)] max-md:w-auto max-md:px-(--panel-inset) max-md:shadow-[inset_0_0.5px_0_var(--color-border-subtle)]",
        className
      )}
      {...props}
    />
  );
}
