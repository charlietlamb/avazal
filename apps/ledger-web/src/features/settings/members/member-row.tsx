import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Member } from "@/api/contract/workspace";
import { IconButton } from "@/components/controls/icon-button";
import { moreGlyph } from "@/components/icon/glyphs/common-glyphs";
import { PersonAvatar } from "@/components/person-avatar/person-avatar";
import { Settings } from "@/features/settings/layout/settings";
import { ROLE_OPTIONS } from "@/features/settings/role-options";
import { useLedgerForm } from "@/hooks/form/use-ledger-form";
import {
  membersOptions,
  updateMemberMutation,
} from "@/queries/settings-queries";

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
      update.mutateAsync({ id: member.person.id, role: value.role }),
  });

  return (
    <Settings.Item>
      <PersonAvatar person={member.person} />
      <span className="grow basis-0 font-medium text-ink text-label/4.5">
        {member.person.name}
      </span>
      <form.AppField
        listeners={{ onChange: () => form.handleSubmit() }}
        name="role"
      >
        {(field) => (
          <field.SelectField
            aria-label={`Role for ${member.person.name}`}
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
