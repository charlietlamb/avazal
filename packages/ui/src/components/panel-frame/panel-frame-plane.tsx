import { PanelFrameRoot } from "@avazal/ui/components/panel-frame/panel-frame-root";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function PanelFramePlane({
  children,
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex h-full min-h-0 bg-background p-2", className)}
      {...props}
    >
      <PanelFrameRoot className="min-w-0 [--pane-edge:var(--color-border)]">
        {children}
      </PanelFrameRoot>
    </div>
  );
}
