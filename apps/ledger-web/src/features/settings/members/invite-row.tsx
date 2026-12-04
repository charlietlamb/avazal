import type { Invite } from "@/api/contract/workspace";
import { Button } from "@/components/controls/button";
import { IconButton } from "@/components/controls/icon-button";
import { closeGlyph, mailGlyph } from "@/components/icon/glyphs/common-glyphs";
import { Icon } from "@/components/icon/icon";
import { Settings } from "@/features/settings/layout/settings";
import { ROLE_OPTIONS } from "@/features/settings/role-options";
import { useLedgerForm } from "@/hooks/form/use-ledger-form";

export function InviteRow({ invite }: { readonly invite: Invite }) {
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
      <IconButton aria-label="Revoke invite" glyph={closeGlyph} size={14} />
    </Settings.Item>
  );
}
