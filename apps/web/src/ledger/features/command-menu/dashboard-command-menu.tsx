import { CommandDialog } from "@avazal/ui/components/ui/dialog/command-dialog";
import { PALETTE_DIALOG } from "@avazal/ui/lib/popup";
import { DashboardCommandList } from "@/ledger/features/command-menu/dashboard-command-list";
import {
  setDashboardMenuOpen,
  useDashboardMenuOpen,
} from "@/ledger/features/command-menu/dashboard-menu-store";
import { useDashboardMenuKey } from "@/ledger/features/command-menu/use-dashboard-menu-key";

const close = () => setDashboardMenuOpen(false);

export function DashboardCommandMenu() {
  useDashboardMenuKey();
  return (
    <CommandDialog
      className={PALETTE_DIALOG}
      description="Jump to a page or chain, or search events"
      onOpenChange={setDashboardMenuOpen}
      open={useDashboardMenuOpen()}
      title="Command menu"
    >
      <DashboardCommandList onClose={close} />
    </CommandDialog>
  );
}
