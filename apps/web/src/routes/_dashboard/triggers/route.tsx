import { createFileRoute, Outlet } from "@tanstack/react-router";
import { LedgerTriggersHeader } from "@/components/dashboard/ledger-triggers-header";
import { TriggersHeader } from "@/components/triggers/triggers-header";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { TriggersBackendContext } from "@/triggers/triggers-backend";

export const Route = createFileRoute("/_dashboard/triggers")({
  component: LedgerTriggersRoute,
});

function LedgerTriggersRoute() {
  return (
    <TriggersBackendContext value={ledgerTriggers}>
      <TriggersHeader value={LedgerTriggersHeader}>
        <PanelRoot>
          <Outlet />
        </PanelRoot>
      </TriggersHeader>
    </TriggersBackendContext>
  );
}
