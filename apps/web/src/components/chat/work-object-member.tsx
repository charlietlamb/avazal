import type { ExternalId } from "@avazal/schema/chat-ids";
import { memberSpeaker } from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MemberLink } from "@/components/chat/member-link";
import { MemberName } from "@/components/chat/member-name";

export function WorkObjectMember({
  memberId,
}: {
  readonly memberId: ExternalId;
}) {
  const { members } = useChatDirectory();
  return (
    <MemberLink
      className="flex h-5.5 min-w-0 items-center gap-1.25 rounded-sm bg-chip pr-1.75 pl-0.5"
      memberId={memberId}
    >
      <ChatAvatar size="xs" speaker={memberSpeaker(members, memberId)} />
      <MemberName
        className="truncate font-medium text-ink-body text-xs"
        memberId={memberId}
      />
    </MemberLink>
  );
}
