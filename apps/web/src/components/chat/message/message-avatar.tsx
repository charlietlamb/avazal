import { cn } from "@avazal/ui/lib/utils";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { MemberLink } from "@/components/chat/member-link";
import { useMessage } from "@/components/chat/message/message-context";

const AVATAR = "-mt-px rounded-item";

export function MessageAvatar() {
  const { meta, state } = useMessage();
  const { author } = state.message;
  if (author._tag !== "Member") {
    return (
      <ChatAvatar className={AVATAR} size="message" speaker={meta.speaker} />
    );
  }
  return (
    <MemberLink
      className={cn("h-fit shrink-0", AVATAR)}
      label={`Open ${meta.speaker.name}'s profile`}
      memberId={author.memberId}
    >
      <ChatAvatar size="message" speaker={meta.speaker} />
    </MemberLink>
  );
}
