import type { Conversation } from "@avazal/schema/chat/chat";
import { DropdownMenuSeparator } from "@avazal/ui/components/overlays/dropdown-menu";
import type { ReactNode } from "react";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { detailsOf } from "@/components/chat/channels/menus/conversation-commands";
import { CopyConversationLinkItem } from "@/components/chat/channels/menus/copy-conversation-link-item";
import { LeaveChannelItem } from "@/components/chat/channels/menus/leave-channel-item";
import { MuteMenuItem } from "@/components/chat/channels/menus/mute-menu-item";
import { SidebarConversationMenu } from "@/components/chat/channels/menus/sidebar-conversation-menu";
import { SidebarPlaceItems } from "@/components/chat/channels/menus/sidebar-place-items";
import { CheckIcon, InfoIcon } from "@/components/chat/chat-icons";

export function SidebarChannelMenu({
  children,
  conversation,
  linkOut,
  muted,
  unread,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly linkOut: boolean;
  readonly muted: boolean;
  readonly unread: boolean;
}) {
  const navigate = useChatNavigate();
  const markRead = useMarkConversationRead();
  return (
    <SidebarConversationMenu
      conversationId={conversation.id}
      design="sidebar-channel-menu"
      trigger={children}
    >
      <ChannelMenuItem
        icon={<InfoIcon />}
        label="Channel details"
        onClick={() => navigate(detailsOf(conversation, "about"))}
      />
      <CopyConversationLinkItem conversation={conversation} />
      {unread ? (
        <ChannelMenuItem
          icon={<CheckIcon />}
          label="Mark as read"
          onClick={() =>
            markRead({
              conversationId: conversation.id,
              workspaceId: conversation.workspaceId,
            })
          }
          shortcut="Esc"
        />
      ) : null}
      <DropdownMenuSeparator />
      <SidebarPlaceItems conversation={conversation} />
      {linkOut ? (
        <>
          <DropdownMenuSeparator />
          <MuteMenuItem conversation={conversation} muted={muted} />
        </>
      ) : null}
      <DropdownMenuSeparator />
      <LeaveChannelItem conversation={conversation} />
    </SidebarConversationMenu>
  );
}
