import { ContactAvatar } from "@/components/mail/contact-avatar";
import { InlineTextRow } from "@/components/settings/inline-text-row";
import { SettingsList } from "@/components/settings/settings-list";
import { SettingsRow } from "@/components/settings/settings-row";
import { authClient, unwrap } from "@/lib/auth-client";

const NAME_MAX = 80;

export function ProfileDetails({
  onSaved,
  user,
}: {
  readonly onSaved: () => unknown;
  readonly user: {
    readonly email: string;
    readonly emailVerified: boolean;
    readonly image?: string | null | undefined;
    readonly name: string;
  };
}) {
  return (
    <SettingsList>
      <SettingsRow
        description={user.email}
        leading={
          <ContactAvatar
            email={user.email}
            image={user.image}
            name={user.name}
            owner
            size="lg"
          />
        }
        title={user.name || user.email}
      />
      <InlineTextRow
        description="How teammates see you in Avazal."
        id="profile-name"
        label="Name"
        maxLength={NAME_MAX}
        onSave={(name) => unwrap(authClient.updateUser({ name })).then(onSaved)}
        value={user.name}
      />
      <SettingsRow
        control={
          <span className="truncate text-[13px] text-ink-secondary leading-5">
            {user.email}
          </span>
        }
        description={
          user.emailVerified
            ? "Verified. You sign in with this address."
            : "You sign in with this address."
        }
        title="Email"
      />
    </SettingsList>
  );
}
