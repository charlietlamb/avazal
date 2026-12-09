import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Outlet } from "@tanstack/react-router";
import { Panel } from "@/ledger/components/panel/panel";
import { staffUsageOptions } from "@/staff/staff-queries";

export function StaffLayout() {
  const { data } = useSuspenseQuery(staffUsageOptions());
  if (data !== "forbidden") {
    return <Outlet />;
  }
  return (
    <Panel>
      <Panel.Header />
      <EmptyState variant="table">
        <EmptyState.Title>Staff only</EmptyState.Title>
      </EmptyState>
    </Panel>
  );
}
