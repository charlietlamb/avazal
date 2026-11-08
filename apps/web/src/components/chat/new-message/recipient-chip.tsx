import type { Member } from "@avazal/schema/chat/chat";
import { MemberPhoto } from "@/components/chat/profile/photo/member-photo";

export function RecipientChip({
  member,
  onRemove,
}: {
  readonly member: Member;
  readonly onRemove: () => void;
}) {
  return (
    <span className="flex h-6 max-w-full items-center gap-1.5 rounded-item bg-alpha-8 pr-1.5 pl-0.75">
      <MemberPhoto
        className="size-4 shrink-0 rounded-tile text-3xs leading-3"
        member={member}
        width={16}
      />
      <span className="min-w-0 truncate font-medium text-ink text-xs">
        {member.name}
      </span>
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
