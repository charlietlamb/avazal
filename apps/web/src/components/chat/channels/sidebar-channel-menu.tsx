import type { Conversation } from "@avazal/schema/chat";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { useMarkConversationRead } from "@/chat/use-mark-conversation-read";
import { BellOffIcon } from "@/components/chat/channels/channel-icons";
import {
  ChannelLinkItem,
  ChannelMenuItem,
} from "@/components/chat/channels/channel-menu-item";
import {
  copyConversationLink,
  detailsOf,
} from "@/components/chat/channels/conversation-commands";
import { SidebarPlaceItems } from "@/components/chat/channels/sidebar-place-items";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  CheckIcon,
  InfoIcon,
  LeaveIcon,
  LinkIcon,
} from "@/components/chat/chat-icons";

export function SidebarChannelMenu({
  children,
  conversation,
  unread,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
  readonly unread: boolean;
}) {
  const navigate = useNavigate();
  const markRead = useMarkConversationRead();
  const { capabilities } = useChatDirectory();
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className="w-65" data-design="sidebar-channel-menu">
        <ChannelMenuItem
          icon={<InfoIcon />}
          label="Channel details"
          onClick={() =>
            navigate({
              to: ".",
              search: detailsOf(conversation, "about"),
            }).catch(() => undefined)
          }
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
            <ChannelLinkItem
              icon={<BellOffIcon />}
              label="Mute"
              to={conversation.id}
            />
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
