import { createFileRoute, Outlet } from "@tanstack/react-router";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { TriggersBackendContext } from "@/triggers/triggers-backend";

export const Route = createFileRoute("/_dashboard/triggers")({
  component: LedgerTriggersRoute,
});

function LedgerTriggersRoute() {
  return (
    <TriggersBackendContext value={ledgerTriggers}>
      <PanelRoot>
        <Outlet />
      </PanelRoot>
    </TriggersBackendContext>
  );
}
