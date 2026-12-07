import { DashboardCommandMenu } from "@/ledger/features/command-menu/dashboard-command-menu";
import { OnboardingDialog } from "@/ledger/features/onboarding/onboarding-dialog";

export function DashboardOverlays() {
  return (
    <>
      <DashboardCommandMenu />
      <OnboardingDialog />
    </>
  );
}
