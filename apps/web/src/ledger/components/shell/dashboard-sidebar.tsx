import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import type { ReactNode } from "react";

export function DashboardSidebar({
  children,
  label,
}: {
  readonly children: ReactNode;
  readonly label: string;
}) {
  return (
    <PanelFrame.Sidebar
      aria-label={label}
      className="my-2 gap-px px-3 py-1"
      render={<nav />}
    >
      {children}
    </PanelFrame.Sidebar>
  );
}
