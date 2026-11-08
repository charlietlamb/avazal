import type { ExternalId } from "@avazal/schema/chat/ids";
import { memberSpeaker } from "@/chat/directory/chat-directory";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { MemberLink } from "@/components/chat/members/member-link";
import { MemberName } from "@/components/chat/members/member-name";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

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
