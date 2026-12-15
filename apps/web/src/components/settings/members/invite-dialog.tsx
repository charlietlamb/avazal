import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { InviteEmailField } from "@avazal/ui/components/invite/invite-email-field";
import { InviteMemberForm } from "@avazal/ui/components/invite/invite-member-form";
import { InviteRoleField } from "@avazal/ui/components/invite/invite-role-field";
import { useStore } from "@tanstack/react-form";
import {
  INVITE_ROLE_OPTIONS,
  inviteEmailValidator,
} from "@/settings/members/invite-form";
import { useInviteForm } from "@/settings/members/use-invite-form";

export function InviteDialog({
  onClose,
  open,
}: {
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  const { failure, form } = useInviteForm({ onSent: onClose });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const submit = () => {
    form.handleSubmit().catch(() => undefined);
  };
  return (
    <InviteMemberForm
      onClose={onClose}
      onSubmit={submit}
      open={open}
      pending={submitting}
      title="Invite a teammate"
    >
      <form.AppField
        name="email"
        validators={{ onSubmit: inviteEmailValidator }}
      >
        {() => <InviteEmailField />}
      </form.AppField>
      <form.AppField name="role">
        {() => <InviteRoleField options={INVITE_ROLE_OPTIONS} />}
      </form.AppField>
      {failure === null ? null : (
        <DialogFrame.Failure
          reason={failure}
          title="Couldn't send the invite"
        />
      )}
      <button aria-label="Send invite" className="hidden" type="submit" />
    </InviteMemberForm>
  );
}
