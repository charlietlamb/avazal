import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAccount } from "@/ledger/api/account-context";
import type { Member } from "@/ledger/api/contract/workspace";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  membersOptions,
  updateMemberMutation,
} from "@/ledger/queries/settings-queries";

export function MemberRoleControls({ member }: { readonly member: Member }) {
  const queryClient = useQueryClient();
  const update = useMutation({
    ...updateMemberMutation(useAccount()),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: membersOptions().queryKey }),
  });
  const form = useLedgerForm({
    defaultValues: { role: member.role },
    onSubmit: ({ value }) =>
      update.mutateAsync({ personId: member.personId, role: value.role }),
  });

  return (
    <>
      <form.AppField
        listeners={{ onChange: () => form.handleSubmit() }}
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
