import type { Conversation } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { detailsSearch } from "@/chat/chat-view";
import { useOpenLink } from "@/chat/provider-links";
import { copyConversationLink } from "@/components/chat/channels/conversation-commands";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DotsIcon } from "@/components/chat/chat-icons";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_SEPARATOR,
  MENU_SHORTCUT,
} from "@/components/mail/floating-menu";

export function GroupConversationMenu({
  conversation,
  triggerClassName,
}: {
  readonly conversation: Conversation;
  readonly triggerClassName: string;
}) {
  const navigate = useNavigate();
  const open = useOpenLink();
  const provider = useChatDirectory().capabilities?.linkOut?.label ?? null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="More" className={triggerClassName}>
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={cn(FLOATING_MENU, "w-62 rounded-lg")}
      >
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() =>
            navigate({ to: ".", search: detailsSearch("about") }).catch(
              () => undefined
            )
          }
        >
          Conversation details
        </DropdownMenuItem>
        <DropdownMenuItem className={MENU_ITEM} onClick={openNewMessage}>
          <span className="flex-1">Add people</span>
          <span className={MENU_SHORTCUT}>Starts a new group</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() =>
            openChannelDialog({ kind: "edit", conversation, field: "topic" })
          }
        >
          Edit topic
        </DropdownMenuItem>
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() => copyConversationLink(conversation)}
        >
          Copy link
        </DropdownMenuItem>
        {provider === null ? null : (
          <>
            <DropdownMenuSeparator className={MENU_SEPARATOR} />
            <DropdownMenuItem
              className={MENU_ITEM}
              onClick={() => open(conversation.id)}
            >
              <span className="flex-1">Convert to channel</span>
              <span className={MENU_SHORTCUT}>↗ Open in {provider}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
