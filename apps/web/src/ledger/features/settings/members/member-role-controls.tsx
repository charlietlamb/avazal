import type { Member } from "@/ledger/api/contract/workspace";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { useChangeRole } from "@/ledger/features/settings/members/use-change-role";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { QUIETLY } from "@/ledger/features/settings/save/autosave-listeners";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";

export function MemberRoleControls({ member }: { readonly member: Member }) {
  const changeRole = useChangeRole(member.personId, (role) =>
    form.setFieldValue("role", role, QUIETLY)
  );
  const form = useLedgerForm({ defaultValues: { role: member.role } });

  return (
    <>
      <form.AppField
        listeners={{
          onChange: ({ value }) =>
            changeRole.mutate({ personId: member.personId, role: value }),
        }}
        name="role"
      >
        {(field) => (
          <field.SelectField
            aria-label={`Role for ${member.name}`}
            options={ROLE_OPTIONS}
          />
        )}
      </form.AppField>
      {member.role === "owner" ? (
        <div className="size-7 shrink-0" />
      ) : (
        <IconButton aria-label="More" glyph={moreGlyph} />
      )}
    </>
  );
}
