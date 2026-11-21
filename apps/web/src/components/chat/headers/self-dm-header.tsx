import { Badge } from "@avazal/ui/components/badge/badge";
import {
  conversationTitle,
  memberSpeaker,
} from "@/chat/directory/chat-directory";
import { ConversationBar } from "@/components/chat/conversation-bar/conversation-bar";
import type { ConversationHeaderProps } from "@/components/chat/headers/header-props";
import { LivePresenceAvatar } from "@/components/chat/headers/live-presence-avatar";
import { UntitledHeader } from "@/components/chat/headers/untitled-header";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SelfDmHeader({ conversation }: ConversationHeaderProps) {
  const { me, members } = useChatDirectory();
  const memberId = conversation.dmMemberId ?? me;
  if (memberId === null) {
    return <UntitledHeader conversation={conversation} />;
  }
  const title = conversationTitle(conversation, members);
  return (
    <ConversationBar source={{ name: title, to: conversation.id }}>
      <ConversationBar.Title className="gap-2">
        <LivePresenceAvatar
          memberId={memberId}
          speaker={memberSpeaker(members, memberId)}
        />
        <ConversationBar.Name>{title}</ConversationBar.Name>
        <Badge size="sm" variant="chip">
          you
        </Badge>
      </ConversationBar.Title>
      <ConversationBar.Topic>
        Notes, drafts and links for yourself
      </ConversationBar.Topic>
      <ConversationBar.Source />
      <ConversationBar.More />
    </ConversationBar>
  );
}
