import type { Conversation } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { detailsSearch } from "@/chat/chat-view";
import {
  AppsIcon,
  MoveIcon,
  PlusIcon,
  TemplateIcon,
  WorkflowIcon,
} from "@/components/chat/channels/channel-icons";
import {
  CHANNEL_MENU_ITEM,
  ChannelLinkItem,
  ChannelMenuItem,
} from "@/components/chat/channels/channel-menu-item";
import {
  copyConversationLink,
  copyConversationName,
} from "@/components/chat/channels/conversation-commands";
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
  FLOATING_MENU,
  MENU_CARET,
  MENU_ICON,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";

export function ConversationMenu({
  conversation,
  triggerClassName,
}: {
  readonly conversation: Conversation;
  readonly triggerClassName: string;
}) {
  const navigate = useNavigate();
  const openDetails = (tab: "about" | "settings") =>
    navigate({ to: ".", search: detailsSearch(tab) }).catch(() => undefined);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More" className={triggerClassName}>
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn(FLOATING_MENU, "w-70")}>
        <ChannelMenuItem
          icon={<InfoIcon />}
          label="Channel details"
          onClick={() => openDetails("about")}
        />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger
            caretClassName={MENU_CARET}
            className={CHANNEL_MENU_ITEM}
          >
            <span className={cn(MENU_ICON, "flex items-center justify-center")}>
              <CopyIcon />
            </span>
            <span className="flex-1">Copy</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className={cn(FLOATING_MENU, "w-50")}>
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
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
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
          icon={<TemplateIcon />}
          label="Add a template"
          to={conversation.id}
        />
        <ChannelLinkItem
          icon={<WorkflowIcon />}
          label="Add a workflow"
          to={conversation.id}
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
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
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
