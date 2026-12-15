import { InviteEmailField } from "@avazal/ui/components/invite/invite-email-field";
import { InviteMemberForm } from "@avazal/ui/components/invite/invite-member-form";
import { InviteRoleField } from "@avazal/ui/components/invite/invite-role-field";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import type { Role } from "@/ledger/api/contract/workspace";
import { useInviteMutations } from "@/ledger/features/settings/members/use-invite-mutations";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";

const DEFAULT_ROLE: Role = "member";

export function InviteDialog({ onClose }: { readonly onClose: () => void }) {
  const { invite } = useInviteMutations();
  const form = useAppForm({
    defaultValues: { email: "", role: DEFAULT_ROLE },
    onSubmit: ({ value }) => invite.mutate(value, { onSuccess: onClose }),
  });
  const ready = useStore(
    form.store,
    (state) => state.values.email.trim() !== ""
  );
  const submit = () => {
    if (ready && !invite.isPending) {
      form.handleSubmit().catch(() => undefined);
    }
  };
  return (
    <InviteMemberForm
      disabled={!ready}
      onClose={onClose}
      onSubmit={submit}
      pending={invite.isPending}
      title="Invite member"
    >
      <form.AppField name="email">{() => <InviteEmailField />}</form.AppField>
      <form.AppField name="role">
        {() => <InviteRoleField options={[...ROLE_OPTIONS]} />}
      </form.AppField>
    </InviteMemberForm>
  );
}
