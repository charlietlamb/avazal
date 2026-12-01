import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { PANEL_SURFACE } from "@/components/shell/app-sidebar-style";

export function PanePlane({
  children,
  design,
}: {
  readonly children: ReactNode;
  readonly design: string;
}) {
  return (
    <div className="flex h-full min-h-0 bg-background p-2" data-design={design}>
      <div
        className={cn(
          PANEL_SURFACE,
          "min-w-0 [--pane-edge:var(--color-border)]"
        )}
      >
        {children}
      </div>
    </div>
  );
}
