import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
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
    <DialogPanel
      onClose={onClose}
      open={open}
      pending={submitting}
      title="Invite a teammate"
      width="form"
    >
      <form
        className="contents"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <form.AppField
          name="email"
          validators={{ onSubmit: inviteEmailValidator }}
        >
          {(field) => (
            <field.TextField
              autoComplete="off"
              label="Email"
              placeholder="name@company.com"
              size="default"
              type="email"
            />
          )}
        </form.AppField>
        <form.AppField name="role">
          {(field) => (
            <field.SelectField
              label="Role"
              options={[...INVITE_ROLE_OPTIONS]}
              size="default"
            />
          )}
        </form.AppField>
        {failure === null ? null : (
          <DialogFrame.Failure
            reason={failure}
            title="Couldn't send the invite"
          />
        )}
        <button aria-label="Send invite" className="hidden" type="submit" />
        <DialogFooter
          label="Send invite"
          onCancel={onClose}
          onConfirm={submit}
          pending={submitting}
          pendingLabel="Sending…"
        />
      </form>
    </DialogPanel>
  );
}
