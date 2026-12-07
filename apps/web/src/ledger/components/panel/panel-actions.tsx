import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelActions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "layout-end ml-auto flex shrink-0 items-center gap-2",
        className
      )}
      {...props}
    />
  );
}
