import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import type { ReactNode } from "react";
import { MobileNav } from "@/ledger/components/shell/mobile-nav";

export function DashboardFrame({
  children,
  nav,
}: {
  readonly children: ReactNode;
  readonly nav: ReactNode;
}) {
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-background font-display text-xs/4 antialiased md:flex-row">
      <MobileNav>{nav}</MobileNav>
      <div className="hidden w-58 shrink-0 md:flex">{nav}</div>
      <PanelFrame.Plane className="h-auto min-h-0 flex-1 max-md:pt-0 md:pl-0">
        {children}
      </PanelFrame.Plane>
    </div>
  );
}
