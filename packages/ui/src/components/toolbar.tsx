import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function Toolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-1.5 overflow-x-auto px-6 pt-3.5 pb-2.5",
        className
      )}
      role="toolbar"
      {...props}
    />
  );
}

export function ToolbarSpacer() {
  return <span aria-hidden className="flex-1" />;
}
