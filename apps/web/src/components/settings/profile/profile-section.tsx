import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { FormSaveActions } from "@/components/settings/forms/form-save-actions";
import { InlineTextFormElement } from "@/components/settings/forms/inline-text-row";
import { SettingsSection } from "@/components/settings/layout/settings-section";
import {
  ProfileDetails,
  type ProfileUser,
} from "@/components/settings/profile/profile-details";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { useInlineTextForm } from "@/settings/forms/use-inline-text-form";
import { DeleteAccountSection } from "./delete-account-section";

const FORM_ID = "profile-form";

const PLACEHOLDER_USER: ProfileUser = {
  email: "you@example.com",
  emailVerified: true,
  image: null,
  name: "Your name",
};

function ProfileForm({
  loading,
  onSaved,
  user,
}: {
  readonly loading: boolean;
  readonly onSaved: () => unknown;
  readonly user: ProfileUser;
}) {
  const { form, saveState } = useInlineTextForm({
    onSave: (name) => unwrap(authClient.updateUser({ name })).then(onSaved),
    value: user.name,
  });
  return (
    <SettingsSection
      actions={<FormSaveActions disabled={loading} form={form} id={FORM_ID} />}
      description="How you appear in Avazal and how you sign in."
      section="profile"
    >
      <InlineTextFormElement form={form} id={FORM_ID}>
        <SkeletonScope loading={loading}>
          <ProfileDetails form={form} saveState={saveState} user={user} />
        </SkeletonScope>
      </InlineTextFormElement>
    </SettingsSection>
  );
}

export function ProfileSection() {
  const session = authClient.useSession();
  const user = session.data?.user;
  return (
    <div className="flex flex-col gap-6">
      <ProfileForm
        key={user?.id ?? "loading"}
        loading={user === undefined}
        onSaved={() => session.refetch()}
        user={user ?? PLACEHOLDER_USER}
      />
      <DeleteAccountSection email={user?.email ?? ""} />
    </div>
  );
}
