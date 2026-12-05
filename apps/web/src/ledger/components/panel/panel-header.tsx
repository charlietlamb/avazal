import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { SidebarToggle } from "@/ledger/components/shell/sidebar-toggle";

export function PanelHeader({
  className,
  children,
  ...props
}: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex h-13 shrink-0 items-center gap-2 pr-4 pl-3 shadow-[inset_0_-0.5px_0_var(--color-border-subtle)]",
        className
      )}
      {...props}
    >
      <SidebarToggle />
      <div className="mr-0.5 h-3.5 w-px shrink-0 bg-line-strong" />
      {children}
    </header>
  );
}
