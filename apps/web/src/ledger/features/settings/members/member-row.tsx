import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Member } from "@/ledger/api/contract/workspace";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { moreGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { PersonAvatar } from "@/ledger/components/person-avatar/person-avatar";
import { Settings } from "@/ledger/features/settings/layout/settings";
import { ROLE_OPTIONS } from "@/ledger/features/settings/role-options";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  membersOptions,
  updateMemberMutation,
} from "@/ledger/queries/settings-queries";

export function MemberRow({ member }: { readonly member: Member }) {
  const queryClient = useQueryClient();
  const update = useMutation({
    ...updateMemberMutation(),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: membersOptions().queryKey }),
  });
  const form = useLedgerForm({
    defaultValues: { role: member.role },
    onSubmit: ({ value }) =>
      update.mutateAsync({ id: member.personId, role: value.role }),
  });

  return (
    <Settings.Item>
      <PersonAvatar person={{ ...member, id: member.personId }} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {member.name}
      </span>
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
    </Settings.Item>
  );
}
