import { useWarmBoards } from "@/components/dashboard/use-warm-boards";
import { AppSidebar } from "@/ledger/components/shell/app-sidebar";
import { account } from "@/lib/ledger-account/account";
import { StaffNav } from "@/staff/staff-nav";

export function LedgerNav() {
  useWarmBoards();
  return (
    <AppSidebar account={account}>
      <StaffNav />
    </AppSidebar>
  );
}
