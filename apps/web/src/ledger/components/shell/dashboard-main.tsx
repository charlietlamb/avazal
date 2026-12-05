import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { Toast } from "@avazal/ui/components/toast/toast";
import { ToastAlertIcon } from "@avazal/ui/components/toast/toast-icons";
import { ResizablePanel } from "@avazal/ui/components/ui/resizable";
import { useSidebar } from "@avazal/ui/components/ui/sidebar/sidebar-provider";
import { cn } from "@avazal/ui/lib/utils";
import { type ReactNode, use } from "react";
import { SignOutContext } from "@/ledger/components/shell/sign-out-context";

const MAIN_MIN_WIDTH = 360;
const VISIBLE = { overflow: "visible" } as const;

export function DashboardMain({ children }: { readonly children: ReactNode }) {
  const { open, isMobile } = useSidebar();
  const signOut = use(SignOutContext);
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
      <PanelFrame className="min-w-0 flex-col [--pane-edge:var(--color-border)]">
        {signOut?.showRecovery ? (
          <Toast className="absolute inset-x-3 bottom-3 z-20 max-w-[calc(100%-1.5rem)]">
            <Toast.Body variant="alert">
              <Toast.Icon render={<ToastAlertIcon />} tone="destructive" />
              <Toast.Lines
                title={signOut.isPending ? "Signing out…" : "Couldn't sign out"}
              />
              <Toast.Action
                aria-disabled={signOut.isPending}
                className="focus-visible:outline-hidden focus-visible:ring-foreground"
                onClick={signOut.run}
              >
                Retry
              </Toast.Action>
            </Toast.Body>
          </Toast>
        ) : null}
        {children}
      </PanelFrame>
    </ResizablePanel>
  );
}
