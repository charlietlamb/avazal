import type { Conversation } from "@avazal/schema/chat/chat";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { copyConversationLink } from "@/components/chat/channels/menus/conversation-commands";
import { LinkIcon } from "@/components/chat/chat-icons";

export function CopyConversationLinkItem({
  conversation,
}: {
  readonly conversation: Conversation;
}) {
  return (
    <ChannelMenuItem
      icon={<LinkIcon />}
      label="Copy link"
      onClick={() => copyConversationLink(conversation)}
    />
  );
}
