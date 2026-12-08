import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function Toolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    /* biome-ignore lint/a11y/noNoninteractiveElementInteractions: a scrolled toolbar reveals the control that takes keyboard focus */
    <div
      className={cn(
        "flex h-14 shrink-0 scroll-px-4 items-center gap-1.5 overflow-x-auto pt-1 pr-4 pl-(--panel-inset) [scrollbar-width:none] *:shrink-0",
        className
      )}
      onFocus={(event) =>
        event.target.scrollIntoView({ block: "nearest", inline: "nearest" })
      }
      role="toolbar"
      {...props}
    />
  );
}
