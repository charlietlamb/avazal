import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarItemLabel({
  className,
  ...props
}: ComponentProps<"span">) {
  return <span className={cn("flex-1 truncate", className)} {...props} />;
}
