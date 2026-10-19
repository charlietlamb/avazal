import { Button } from "@avazal/ui/components/button";
import { SignOutIcon } from "@phosphor-icons/react";
import { ProfileDetails } from "@/components/settings/profile/profile-details";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { authClient, signOut } from "@/lib/auth-client";

export function ProfileSection() {
  const session = authClient.useSession();
  const user = session.data?.user;
  return (
    <SettingsSection
      description="Your name and the email you sign in with."
      section="profile"
    >
      {user ? (
        <ProfileDetails onSaved={() => session.refetch()} user={user} />
      ) : (
        <div className="h-[181px] animate-pulse rounded-[10px] border border-border" />
      )}
      <SettingsGroup title="Session">
        <SettingsList>
          <SettingsRow
            description="Sign out of Avazal in this browser."
            title="Sign out"
          >
            <Button onClick={signOut} size="mail" variant="line">
              <SignOutIcon />
              Sign out
            </Button>
          </SettingsRow>
        </SettingsList>
      </SettingsGroup>
    </SettingsSection>
  );
}
