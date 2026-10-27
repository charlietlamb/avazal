import { ChatAvatar } from "@/components/chat/chat-avatar";
import { MemberLink } from "@/components/chat/member-link";
import { useMessage } from "@/components/chat/message/message-context";

export function MessageAvatar() {
  const { meta, state } = useMessage();
  const { author } = state.message;
  if (author._tag !== "Member") {
    return <ChatAvatar size="md" speaker={meta.speaker} />;
  }
  return (
    <MemberLink
      className="h-fit shrink-0 rounded-md"
      label={`Open ${meta.speaker.name}'s profile`}
      memberId={author.memberId}
    >
      <ChatAvatar size="md" speaker={meta.speaker} />
    </MemberLink>
  );
}
