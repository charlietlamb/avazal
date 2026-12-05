import { CommandDialog } from "@avazal/ui/components/ui/dialog/command-dialog";
import { PALETTE_DIALOG } from "@avazal/ui/lib/popup";
import { type ReactNode, useCallback, useState } from "react";
import { DashboardCommandList } from "@/ledger/features/command-menu/dashboard-command-list";
import { DashboardMenuContext } from "@/ledger/features/command-menu/dashboard-menu-context";
import { useDashboardMenuKey } from "@/ledger/features/command-menu/use-dashboard-menu-key";

export function DashboardCommandMenu({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useDashboardMenuKey(useCallback(() => setOpen((shown) => !shown), []));
  return (
    <DashboardMenuContext value={setOpen}>
      {children}
      <CommandDialog
        className={PALETTE_DIALOG}
        description="Jump to a page or chain, or search events"
        onOpenChange={setOpen}
        open={open}
        title="Command menu"
      >
        <DashboardCommandList onClose={() => setOpen(false)} />
      </CommandDialog>
    </DashboardMenuContext>
  );
}
