import { showsSampleData } from "@/ledger/api/ledger";
import { Panel } from "@/ledger/components/panel/panel";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { DetailsSection } from "@/ledger/features/settings/profile/details-section";
import { PasskeysSection } from "@/ledger/features/settings/profile/passkeys-section";
import { SessionsSection } from "@/ledger/features/settings/profile/sessions-section";

export function ProfilePage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title live>Profile</Panel.Title>
      </Panel.Header>
      <Settings>
        <DetailsSection />
        {showsSampleData && <PasskeysSection />}
        <SessionsSection />
      </Settings>
    </Panel>
  );
}
