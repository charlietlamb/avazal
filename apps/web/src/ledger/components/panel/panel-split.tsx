import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelSplit({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-0 grow basis-0 max-md:flex-col max-md:overflow-y-auto max-md:overscroll-y-contain",
        className
      )}
      {...props}
    />
  );
}
