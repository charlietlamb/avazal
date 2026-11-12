import type { Conversation } from "@avazal/schema/chat/chat";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { copyConversationLink } from "@/components/chat/channels/menus/conversation-commands";
import { ConversationOpenItems } from "@/components/chat/channels/menus/conversation-open-items";
import { SidebarPlaceItems } from "@/components/chat/channels/menus/sidebar-place-items";
import { LinkIcon } from "@/components/chat/chat-icons";

export function SidebarDirectMenu({
  children,
  conversation,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className="w-65" data-design="sidebar-direct-menu">
        <ConversationOpenItems conversationId={conversation.id} />
        <ChannelMenuItem
          icon={<LinkIcon />}
          label="Copy link"
          onClick={() => copyConversationLink(conversation)}
        />
        <DropdownMenuSeparator />
        <SidebarPlaceItems conversation={conversation} />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
