import { createFileRoute, Outlet } from "@tanstack/react-router";
import { LedgerTriggersHeader } from "@/components/dashboard/ledger-triggers-header";
import { TriggersHeader } from "@/components/triggers/triggers-header";
import { PanelRoot } from "@/ledger/components/panel/panel-root";
import { useLedgerCatalog } from "@/triggers/ledger-catalog";
import { ledgerTriggers } from "@/triggers/ledger-triggers";
import { TriggersBackendContext } from "@/triggers/triggers-backend";

export const Route = createFileRoute("/_dashboard/triggers")({
  component: LedgerTriggersRoute,
});

function LedgerTriggersRoute() {
  const ledgerCatalog = useLedgerCatalog();
  const backend = { ...ledgerTriggers, ledgerCatalog };
  return (
    <TriggersBackendContext value={backend}>
      <TriggersHeader value={LedgerTriggersHeader}>
        <PanelRoot>
          <Outlet />
        </PanelRoot>
      </TriggersHeader>
    </TriggersBackendContext>
  );
}
