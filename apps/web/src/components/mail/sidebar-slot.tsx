import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";

export const SIDEBAR_SLOT_TEXT =
  "font-normal text-2xs text-ink-faint tabular-nums leading-3.5";

export function SidebarSlot({
  children,
  className,
}: {
  readonly children?: ReactNode;
  readonly className?: string;
}) {
  return (
    <span
      className={cn(
        "flex h-4.5 min-w-4.5 shrink-0 items-center justify-center",
        SIDEBAR_SLOT_TEXT,
        className
      )}
      data-slot="sidebar-slot"
    >
      {children}
    </span>
  );
}
