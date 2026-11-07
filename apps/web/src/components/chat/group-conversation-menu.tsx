import type { Conversation } from "@avazal/schema/chat/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { detailsSearch } from "@/chat/chat-search-patches";
import { ChannelLinkItem } from "@/components/chat/channels/channel-link-item";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import { copyConversationLink } from "@/components/chat/channels/conversation-commands";
import { useChatDirectory } from "@/components/chat/chat-context";
import {
  DotsIcon,
  InfoIcon,
  LinkIcon,
  LockIcon,
  PersonAddIcon,
  TopicIcon,
} from "@/components/chat/chat-icons";

export function GroupConversationMenu({
  conversation,
  triggerClassName,
}: {
  readonly conversation: Conversation;
  readonly triggerClassName: string;
}) {
  const navigate = useNavigate();
  const linkOut = useChatDirectory().capabilities?.linkOut ?? null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More" className={triggerClassName}>
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-75">
        <ChannelMenuItem
          icon={<InfoIcon />}
          label="Conversation details"
          onClick={() =>
            navigate({ to: ".", search: detailsSearch("about") }).catch(
              () => undefined
            )
          }
        />
        <ChannelMenuItem
          icon={<TopicIcon />}
          label="Edit topic"
          onClick={() =>
            openChannelDialog({ kind: "edit", conversation, field: "topic" })
          }
        />
        <ChannelMenuItem
          icon={<LinkIcon />}
          label="Copy link"
          onClick={() => copyConversationLink(conversation)}
        />
        {linkOut === null ? null : (
          <>
            <DropdownMenuSeparator />
            <ChannelLinkItem
              icon={<PersonAddIcon />}
              label="Add people"
              to={conversation.id}
            />
            <ChannelLinkItem
              icon={<LockIcon />}
              label="Make a private channel"
              to={conversation.id}
            />
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
