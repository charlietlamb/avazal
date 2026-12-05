import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Role } from "@/ledger/api/contract/workspace";
import { Button } from "@/ledger/components/controls/button";
import { Dialog } from "@/ledger/components/dialog/dialog";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { DialogField } from "@/ledger/features/settings/layout/dialog-field";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  inviteMemberMutation,
  invitesOptions,
} from "@/ledger/queries/settings-queries";

const DEFAULT_ROLE: Role = "member";

export function InviteDialog() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const invite = useMutation({
    ...inviteMemberMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: invitesOptions().queryKey }),
  });
  const form = useLedgerForm({
    defaultValues: { email: "", role: DEFAULT_ROLE },
    onSubmit: async ({ value, formApi }) => {
      await invite.mutateAsync(value);
      formApi.reset();
      setOpen(false);
    },
  });

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <Dialog.Trigger render={<Button variant="primary" />}>
        <Icon glyph={plusGlyph} size={12} />
        Invite
      </Dialog.Trigger>
      <Dialog.Popup className="w-120">
        <Dialog.Header>Invite member</Dialog.Header>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}
        >
          <div className="flex flex-col gap-2">
            <DialogField label="Email">
              <form.AppField name="email">
                {(field) => (
                  <field.TextField
                    aria-label="Email"
                    className="w-auto grow basis-0"
                    type="email"
                  />
                )}
              </form.AppField>
            </DialogField>
            <DialogField label="Role">
              <form.AppField name="role">
                {(field) => (
                  <field.SelectField
                    aria-label="Role"
                    className="w-auto grow basis-0"
                    options={ROLE_OPTIONS}
                    variant="raised"
                  />
                )}
              </form.AppField>
            </DialogField>
          </div>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Dialog.Close
              render={<Button className="text-ink-secondary" variant="ghost" />}
            >
              Cancel
            </Dialog.Close>
            <form.Subscribe selector={(state) => state.values.email}>
              {(email) => (
                <Button
                  disabled={email.trim().length === 0}
                  type="submit"
                  variant="primary"
                >
                  Send invite
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog.Popup>
    </Dialog>
  );
}
