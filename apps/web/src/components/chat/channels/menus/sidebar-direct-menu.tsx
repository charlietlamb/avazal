import type { Conversation } from "@avazal/schema/chat/chat";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { CopyConversationLinkItem } from "@/components/chat/channels/menus/copy-conversation-link-item";
import { SidebarConversationMenu } from "@/components/chat/channels/menus/sidebar-conversation-menu";
import { SidebarPlaceItems } from "@/components/chat/channels/menus/sidebar-place-items";

export function SidebarDirectMenu({
  children,
  conversation,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
}) {
  return (
    <SidebarConversationMenu
      conversationId={conversation.id}
      design="sidebar-direct-menu"
      trigger={children}
    >
      <CopyConversationLinkItem conversation={conversation} />
      <DropdownMenuSeparator />
      <SidebarPlaceItems conversation={conversation} />
    </SidebarConversationMenu>
  );
}
