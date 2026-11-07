import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { ChannelIntro } from "@/components/chat/channel-intro";
import { useChatDirectory } from "@/components/chat/chat-context";
import { GroupIntro } from "@/components/chat/group-intro";
import { PersonIntro } from "@/components/chat/person-intro";
import { SelfIntro } from "@/components/chat/self-intro";

export function ConversationIntro({
  conversation,
  memberIds,
}: {
  readonly conversation: Conversation;
  readonly memberIds: readonly ExternalId[];
}) {
  const { me } = useChatDirectory();
  switch (conversation.kind) {
    case "group":
      return <GroupIntro memberIds={memberIds} />;
    case "channel":
    case "private":
      return <ChannelIntro conversation={conversation} />;
    case "self":
      return me === null ? null : <SelfIntro memberId={me} />;
    case "dm":
      return conversation.dmMemberId === null ? null : (
        <PersonIntro memberId={conversation.dmMemberId} />
      );
    default:
      return null;
  }
}
