import type { Invite } from "@/ledger/api/contract/workspace";
import { Button } from "@/ledger/components/controls/button";
import { IconButton } from "@/ledger/components/controls/icon-button";
import {
  closeGlyph,
  mailGlyph,
} from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { useInviteMutations } from "@/ledger/features/settings/members/use-invite-mutations";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

export function InviteRow({ invite }: { readonly invite: Invite }) {
  const { cancel } = useInviteMutations();
  const form = useLedgerForm({ defaultValues: { role: invite.role } });

  return (
    <Settings.Item>
      <div className="flex size-5 shrink-0 items-center justify-center rounded-sm text-icon shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
        <Icon glyph={mailGlyph} size={12} />
      </div>
      <span className="grow basis-0 text-ink-body text-label/4.5">
        {invite.email}
      </span>
      <Button className="px-2" variant="ghost">
        Resend
      </Button>
      <form.AppField name="role">
        {(field) => (
          <field.SelectField
            aria-label={`Role for ${invite.email}`}
            options={ROLE_OPTIONS}
          />
        )}
      </form.AppField>
      <IconButton
        aria-label="Revoke invite"
        glyph={closeGlyph}
        onClick={() => cancel.mutate(invite.id)}
        size={14}
      />
    </Settings.Item>
  );
}
