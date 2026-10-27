import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarItemIcon({
  className,
  ...props
}: ComponentProps<"span">) {
  return (
    <span
      className={cn("flex w-3.5 shrink-0 justify-center", className)}
      {...props}
    />
  );
}
