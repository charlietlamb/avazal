import { Avatar } from "@avazal/ui/components/avatar/avatar";
import {
  conversationTitle,
  firstName,
  memberSpeaker,
} from "@/chat/chat-directory";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ConversationBar } from "@/components/chat/conversation-bar";
import { CONVERSATION_BAR_BUTTON } from "@/components/chat/conversation-bar/conversation-bar-button";
import { GroupConversationMenu } from "@/components/chat/group-conversation-menu";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";

export function GroupDmHeader({
  conversation,
  memberIds,
}: ConversationHeaderProps) {
  const { me, members } = useChatDirectory();
  const faces = memberIds.filter((id) => id !== me).slice(0, 3);
  return (
    <ConversationBar
      source={{
        name: conversationTitle(conversation, members),
        to: conversation.id,
      }}
    >
      <ConversationBar.Title className="gap-2">
        <Avatar.Stack>
          {faces.map((id) => (
            <ChatAvatar
              key={id}
              size="sm"
              speaker={memberSpeaker(members, id)}
            />
          ))}
        </Avatar.Stack>
        <ConversationBar.Name>
          {conversation.name ??
            faces.map((id) => firstName(members, id)).join(", ")}
        </ConversationBar.Name>
      </ConversationBar.Title>
      <ConversationBar.Topic>
        {conversation.topic ?? conversation.purpose}
      </ConversationBar.Topic>
      <ConversationBar.Bell conversationId={conversation.id} />
      <GroupConversationMenu
        conversation={conversation}
        triggerClassName={CONVERSATION_BAR_BUTTON}
      />
    </ConversationBar>
  );
}
