import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { ResizablePanel } from "@avazal/ui/components/ui/resizable";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { toastHostRef } from "@avazal/ui/lib/notifications/toast-host";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, useState } from "react";

const MAIN_MIN_WIDTH = 360;
const VISIBLE = { overflow: "visible" } as const;

export function DashboardMain({ children }: { readonly children: ReactNode }) {
  const { open, isMobile } = useSidebar();
  const [claimToasts] = useState(toastHostRef);
  return (
    <ResizablePanel
      className={cn(
        "flex min-w-0 flex-col py-2 pr-2",
        open && !isMobile ? "pl-0" : "pl-2"
      )}
      id="main"
      minSize={MAIN_MIN_WIDTH}
      style={VISIBLE}
    >
      <PanelFrame
        className="min-w-0 flex-col [--pane-edge:var(--color-border)] has-[footer]:[--toast-lift:3.5rem]"
        ref={claimToasts}
      >
        {children}
      </PanelFrame>
    </ResizablePanel>
  );
}
