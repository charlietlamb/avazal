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
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { useMarkConversationRead } from "@/chat/messages/use-mark-conversation-read";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import {
  copyConversationLink,
  detailsOf,
} from "@/components/chat/channels/menus/conversation-commands";
import { ConversationOpenItems } from "@/components/chat/channels/menus/conversation-open-items";
import { MuteMenuItem } from "@/components/chat/channels/menus/mute-menu-item";
import { SidebarPlaceItems } from "@/components/chat/channels/menus/sidebar-place-items";
import {
  CheckIcon,
  InfoIcon,
  LeaveIcon,
  LinkIcon,
} from "@/components/chat/chat-icons";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function SidebarChannelMenu({
  children,
  conversation,
  muted,
  unread,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly muted: boolean;
  readonly unread: boolean;
}) {
  const navigate = useChatNavigate();
  const markRead = useMarkConversationRead();
  const { capabilities } = useChatDirectory();
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className="w-65" data-design="sidebar-channel-menu">
        <ConversationOpenItems conversationId={conversation.id} />
        <ChannelMenuItem
          icon={<InfoIcon />}
          label="Channel details"
          onClick={() => navigate(detailsOf(conversation, "about"))}
        />
        <ChannelMenuItem
          icon={<LinkIcon />}
          label="Copy link"
          onClick={() => copyConversationLink(conversation)}
        />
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
        {capabilities?.linkOut ? (
          <>
            <DropdownMenuSeparator />
            <MuteMenuItem conversation={conversation} muted={muted} />
          </>
        ) : null}
        <DropdownMenuSeparator />
        <ChannelMenuItem
          danger
          icon={<LeaveIcon />}
          label="Leave channel"
          onClick={() => openChannelDialog({ kind: "leave", conversation })}
        />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
