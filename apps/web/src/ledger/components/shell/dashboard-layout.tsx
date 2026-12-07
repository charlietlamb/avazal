import { lazy, type ReactNode, Suspense } from "react";
import { DashboardFrame } from "@/ledger/components/shell/dashboard-frame";

const DashboardOverlays = lazy(() =>
  import("@/ledger/components/shell/dashboard-overlays").then(
    ({ DashboardOverlays }) => ({ default: DashboardOverlays })
  )
);

export function DashboardLayout({
  children,
  nav,
}: {
  readonly children: ReactNode;
  readonly nav: ReactNode;
}) {
  return (
    <DashboardFrame nav={nav}>
      {children}
      <Suspense fallback={null}>
        <DashboardOverlays />
      </Suspense>
    </DashboardFrame>
  );
}
