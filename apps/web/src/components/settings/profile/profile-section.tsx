import { Button } from "@avazal/ui/components/button";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { SignOutIcon } from "@phosphor-icons/react";
import { ProfileDetails } from "@/components/settings/profile/profile-details";
import { SettingsGroup } from "@/components/settings/settings-group";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { startSignOut } from "@/errors/show-error-toast";
import { authClient } from "@/lib/auth-client";

const PLACEHOLDER_USER = {
  email: "you@example.com",
  emailVerified: true,
  image: null,
  name: "Your name",
};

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
        <SkeletonScope>
          <ProfileDetails onSaved={() => undefined} user={PLACEHOLDER_USER} />
        </SkeletonScope>
      )}
      <SettingsGroup title="Session">
        <SettingsList>
          <SettingsRow
            action={
              <Button onClick={startSignOut} size="mail" variant="line">
                <SignOutIcon />
                Sign out
              </Button>
            }
            description="Sign out of this account. Other accounts in this browser stay signed in."
            title="Sign out"
          />
        </SettingsList>
      </SettingsGroup>
    </SettingsSection>
  );
}
