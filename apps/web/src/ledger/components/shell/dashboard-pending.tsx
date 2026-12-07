import type { ReactNode } from "react";
import { PanelPending } from "@/ledger/components/panel/panel-pending";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";

export function DashboardPending({ nav }: { readonly nav: ReactNode }) {
  return (
    <DashboardFrame nav={nav}>
      <PanelPending />
    </DashboardFrame>
  );
}
