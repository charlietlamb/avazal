import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
} from "@avazal/ui/components/ui/dialog/dialog";
import { useState } from "react";
import type { Role } from "@/ledger/api/contract/workspace";
import { Button } from "@/ledger/components/controls/button";
import { DialogHeader } from "@/ledger/components/dialog/dialog-header";
import { plusGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { DialogField } from "@/ledger/features/settings/layout/dialog-field";
import { useInviteMutations } from "@/ledger/features/settings/members/use-invite-mutations";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

const DEFAULT_ROLE: Role = "member";

export function InviteDialog() {
  const [open, setOpen] = useState(false);
  const { invite } = useInviteMutations();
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
      <DialogTrigger render={<Button variant="primary" />}>
        <Icon glyph={plusGlyph} size={12} />
        Invite
      </DialogTrigger>
      <DialogContent className="w-120" look="display">
        <DialogHeader>Invite member</DialogHeader>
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
            <DialogClose
              render={<Button className="text-ink-secondary" variant="ghost" />}
            >
              Cancel
            </DialogClose>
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
      </DialogContent>
    </Dialog>
  );
}
