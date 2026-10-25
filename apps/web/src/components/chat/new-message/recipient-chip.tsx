import type { Member } from "@avazal/schema/chat";
import { MemberPhoto } from "@/components/chat/profile/member-photo";

export function RecipientChip({
  member,
  onRemove,
}: {
  readonly member: Member;
  readonly onRemove: () => void;
}) {
  return (
    <span className="flex h-6 items-center gap-1.5 rounded-item bg-alpha-8 pr-1.5 pl-0.75">
      <MemberPhoto
        className="size-4.5 rounded-sm text-3xs leading-3"
        member={member}
      />
      <span className="font-medium text-ink text-xs">{member.name}</span>
      <button
        aria-label={`Remove ${member.name}`}
        className="text-ink-subtle text-xs hover:text-ink"
        onClick={onRemove}
        type="button"
      >
        ×
      </button>
    </span>
  );
}
