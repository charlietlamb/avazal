import { Button } from "@avazal/ui/components/button";
import { BaseDialog } from "@avazal/ui/components/dialog/base-dialog";
import {
  INVITE_ROLE_OPTIONS,
  inviteEmailValidator,
} from "@/settings/invite-form";
import { useInviteForm } from "@/settings/use-invite-form";
import type { MemberActions } from "@/settings/use-members";

export function InviteDialog({
  invite,
  onClose,
  open,
}: {
  readonly invite: MemberActions["invite"];
  readonly onClose: () => void;
  readonly open: boolean;
}) {
  const { failure, form } = useInviteForm({ invite, onSent: onClose });
  return (
    <BaseDialog
      description="They'll get an email with a link to join this workspace."
      onClose={onClose}
      open={open}
      title="Invite a teammate"
    >
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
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
              type="email"
            />
          )}
        </form.AppField>
        <form.AppField name="role">
          {(field) => (
            <field.SelectField
              label="Role"
              options={[...INVITE_ROLE_OPTIONS]}
            />
          )}
        </form.AppField>
        {failure ? (
          <p className="text-destructive text-xs" role="alert">
            {failure}
          </p>
        ) : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <div className="flex justify-end gap-2">
              <Button
                onClick={onClose}
                size="mail"
                type="button"
                variant="quiet"
              >
                Cancel
              </Button>
              <Button
                disabled={submitting}
                size="mail"
                type="submit"
                variant="brand"
              >
                {submitting ? "Sending…" : "Send invite"}
              </Button>
            </div>
          )}
        </form.Subscribe>
      </form>
    </BaseDialog>
  );
}
