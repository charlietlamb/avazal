import type { Member } from "@avazal/schema/chat/chat";
import { RecipientField } from "@avazal/ui/components/inputs/recipient-field";
import type { ReactNode } from "react";
import { RecipientChip } from "@/components/chat/new-message/recipient-chip";

export function ChatRecipientField({
  children,
  members,
  onRemove,
}: {
  readonly children: ReactNode;
  readonly members: readonly Member[];
  readonly onRemove: (member: Member) => void;
}) {
  return (
    <RecipientField>
      {members.map((member) => (
        <RecipientChip
          key={member.externalId}
          member={member}
          onRemove={() => onRemove(member)}
        />
      ))}
      {children}
    </RecipientField>
  );
}
