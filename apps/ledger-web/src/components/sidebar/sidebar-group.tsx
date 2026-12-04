import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarGroup({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-px", className)} {...props} />;
}
