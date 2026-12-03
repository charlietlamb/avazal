import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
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
    <DialogFrame
      initialFocus={() => document.getElementById("email")}
      onClose={onClose}
      open={open}
      pending={submitting}
      width="form"
    >
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>Invite a teammate</DialogFrame.Title>
          <DialogFrame.Description>
            They'll get an email with a link to join this workspace.
          </DialogFrame.Description>
        </DialogFrame.Heading>
        <DialogFrame.Close disabled={submitting} />
      </DialogFrame.Header>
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
    </DialogFrame>
  );
}
