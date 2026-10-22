import { Button } from "@avazal/ui/components/button";
import { StatusPill } from "@avazal/ui/components/status-pill";
import { SignOutIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { InlineTextRow } from "@/components/settings/inline-text-row";
import { SettingsCard } from "@/components/settings/settings-card";
import { startSignOut } from "@/errors/show-error-toast";
import type {
  InlineSaveState,
  InlineTextForm,
} from "@/settings/use-inline-text-form";

const NAME_MAX = 80;

export interface ProfileUser {
  readonly email: string;
  readonly emailVerified: boolean;
  readonly image?: string | null | undefined;
  readonly name: string;
}

function ProfileIdentity({ user }: { readonly user: ProfileUser }) {
  return (
    <div className="flex min-h-16 items-center justify-between gap-4 px-4 py-2">
      <div className="flex min-w-0 items-center gap-3">
        <ContactAvatar
          className="size-9"
          email={user.email}
          image={user.image}
          name={user.name}
          owner
          size="lg"
        />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-ink text-sm">
            {user.name || user.email}
          </span>
          <span className="truncate text-ink-muted text-xs">{user.email}</span>
        </div>
      </div>
      {user.emailVerified ? (
        <StatusPill tone="ok">Verified</StatusPill>
      ) : (
        <StatusPill tone="warning">Unverified</StatusPill>
      )}
    </div>
  );
}

function SignOutStrip() {
  return (
    <div className="flex items-center justify-between gap-4 bg-fill-footer px-4 py-2.5">
      <span className="text-ink-faint text-xs">
        Other accounts in this browser stay signed in.
      </span>
      <Button
        className="gap-1.5"
        onClick={startSignOut}
        size="mail"
        type="button"
        variant="line"
      >
        <SignOutIcon className="size-3.25" />
        Sign out
      </Button>
    </div>
  );
}

export function ProfileDetails({
  form,
  saveState,
  user,
}: {
  readonly form: InlineTextForm;
  readonly saveState: InlineSaveState;
  readonly user: ProfileUser;
}) {
  return (
    <SettingsCard>
      <ProfileIdentity user={user} />
      <InlineTextRow
        description="How teammates see you."
        form={form}
        id="profile-name"
        label="Name"
        maxLength={NAME_MAX}
        saveState={saveState}
      />
      <SignOutStrip />
    </SettingsCard>
  );
}
