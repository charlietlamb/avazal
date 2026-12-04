import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SidebarRoot({ className, ...props }: ComponentProps<"nav">) {
  return (
    <nav
      className={cn("flex w-58 shrink-0 flex-col px-3 py-1", className)}
      {...props}
    />
  );
}
