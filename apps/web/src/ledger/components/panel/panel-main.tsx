import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelMain({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-w-0 grow basis-0 flex-col overflow-y-auto overscroll-y-contain px-(--panel-inset) pt-9 max-md:shrink-0 max-md:basis-auto max-md:overflow-visible max-md:pb-6",
        className
      )}
      {...props}
    />
  );
}
