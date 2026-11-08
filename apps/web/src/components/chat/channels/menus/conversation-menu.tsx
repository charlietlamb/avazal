import type { Conversation } from "@avazal/schema/chat/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { openChannelDialog } from "@/chat/channels/channel-dialogs";
import { detailsSearch } from "@/chat/search/chat-search-patches";
import { useChatNavigate } from "@/chat/view/use-chat-navigate";
import { MoveIcon, PlusIcon } from "@/components/chat/channels/channel-icons";
import { ChannelLinkItem } from "@/components/chat/channels/menus/channel-link-item";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import {
  copyConversationLink,
  copyConversationName,
} from "@/components/chat/channels/menus/conversation-commands";
import {
  ArchiveIcon,
  CopyIcon,
  DotsIcon,
  HashIcon,
  HeadphonesIcon,
  InfoIcon,
  LeaveIcon,
  LinkIcon,
  PencilIcon,
} from "@/components/chat/chat-icons";
import {
  AppsIcon,
  CanvasIcon,
  WorkflowIcon,
} from "@/components/chat/composer/frame/composer-icons";

export function ConversationMenu({
  conversation,
  triggerClassName,
}: {
  readonly conversation: Conversation;
  readonly triggerClassName: string;
}) {
  const navigate = useChatNavigate();
  const openDetails = (tab: "about" | "settings") =>
    navigate(detailsSearch(tab));
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More" className={triggerClassName}>
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-70">
        <ChannelMenuItem
          icon={<InfoIcon />}
          label="Channel details"
          onClick={() => openDetails("about")}
        />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <span className={cn(MENU_ICON, "flex items-center justify-center")}>
              <CopyIcon />
            </span>
            <span className="flex-1">Copy</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-50" side="left">
            <ChannelMenuItem
              icon={<LinkIcon />}
              label="Copy link"
              onClick={() => copyConversationLink(conversation)}
            />
            <ChannelMenuItem
              icon={<HashIcon />}
              label="Copy name"
              onClick={() => copyConversationName(conversation)}
            />
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <ChannelMenuItem
          icon={<PencilIcon />}
          label="Edit settings"
          onClick={() => openDetails("settings")}
        />
        <DropdownMenuSeparator />
        <ChannelLinkItem
          icon={<PlusIcon />}
          label="Add a tab"
          to={conversation.id}
        />
        <ChannelLinkItem
          icon={<HeadphonesIcon />}
          label="Start huddle"
          to={conversation.id}
        />
        <ChannelLinkItem
          icon={<CanvasIcon />}
          label="Add a template"
          to={conversation.id}
        />
        <ChannelMenuItem
          icon={<WorkflowIcon />}
          label="Featured workflows"
          onClick={() => openChannelDialog({ kind: "workflows", conversation })}
        />
        <ChannelLinkItem
          icon={<AppsIcon />}
          label="Apps in channel"
          to={conversation.id}
        />
        <ChannelLinkItem
          icon={<MoveIcon />}
          label="Move channel"
          to={conversation.id}
        />
        <DropdownMenuSeparator />
        {conversation.archived ? null : (
          <ChannelMenuItem
            icon={<ArchiveIcon />}
            label="Archive channel"
            onClick={() => openChannelDialog({ kind: "archive", conversation })}
          />
        )}
        <ChannelMenuItem
          danger
          icon={<LeaveIcon />}
          label="Leave channel"
          onClick={() => openChannelDialog({ kind: "leave", conversation })}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
