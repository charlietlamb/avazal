import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RailFrameRoot({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      className={cn(
        "titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 pt-2 pb-3",
        className
      )}
      {...props}
    />
  );
}
