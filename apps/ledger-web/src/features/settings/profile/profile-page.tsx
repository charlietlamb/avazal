import { Panel } from "@/components/panel/panel";
import { Settings } from "@/features/settings/layout/settings";
import { DetailsSection } from "@/features/settings/profile/details-section";
import { PasskeysSection } from "@/features/settings/profile/passkeys-section";
import { SessionsSection } from "@/features/settings/profile/sessions-section";

export function ProfilePage() {
  return (
    <Panel>
      <Panel.Header>
        <Panel.Title>Profile</Panel.Title>
      </Panel.Header>
      <Settings>
        <DetailsSection />
        <PasskeysSection />
        <SessionsSection />
      </Settings>
    </Panel>
  );
}
