import type { Conversation } from "@avazal/schema/chat";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { BellOffIcon } from "@/components/chat/channels/channel-icons";
import {
  ChannelLinkItem,
  ChannelMenuItem,
} from "@/components/chat/channels/channel-menu-item";
import {
  copyConversationLink,
  detailsOf,
} from "@/components/chat/channels/conversation-commands";
import { InfoIcon, LeaveIcon, LinkIcon } from "@/components/chat/chat-icons";
import { FLOATING_MENU, MENU_SEPARATOR } from "@/components/mail/floating-menu";

export function SidebarChannelMenu({
  children,
  conversation,
}: {
  readonly children: ReactNode;
  readonly conversation: Conversation;
}) {
  const navigate = useNavigate();
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{children}</ContextMenuTrigger>
      <DropdownMenuContent className={cn(FLOATING_MENU, "w-65 rounded-lg")}>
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
        <ChannelLinkItem
          icon={<BellOffIcon />}
          label="Mute"
          to={conversation.id}
        />
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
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
