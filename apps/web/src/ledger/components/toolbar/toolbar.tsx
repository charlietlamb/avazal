import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function Toolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex h-14 shrink-0 items-center gap-1.5 pt-1 pr-4 pl-6",
        className
      )}
      {...props}
    />
  );
}
