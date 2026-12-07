import { DialogFooter } from "@avazal/ui/components/dialog-frame/dialog-footer";
import { DialogPanel } from "@avazal/ui/components/dialog-frame/dialog-panel";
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
    <DialogPanel
      onClose={onClose}
      pending={invite.isPending}
      title="Invite member"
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
        <form.AppField name="email">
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
              options={[...ROLE_OPTIONS]}
              size="default"
            />
          )}
        </form.AppField>
        <DialogFooter
          disabled={!ready}
          label="Send invite"
          onCancel={onClose}
          onConfirm={submit}
          pending={invite.isPending}
          pendingLabel="Sending…"
        />
      </form>
    </DialogPanel>
  );
}
