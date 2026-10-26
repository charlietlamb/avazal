import type { Conversation } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { useNavigate } from "@tanstack/react-router";
import { openChannelDialog } from "@/chat/channel-dialogs";
import { detailsSearch } from "@/chat/chat-view";
import { useOpenLink } from "@/chat/provider-links";
import { copyConversationLink } from "@/components/chat/channels/conversation-commands";
import { useChatDirectory } from "@/components/chat/chat-context";
import { DotsIcon } from "@/components/chat/chat-icons";
import { openNewMessage } from "@/components/chat/new-message/new-message-store";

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
      <DropdownMenuContent align="end" className="w-62">
        <DropdownMenuItem
          onClick={() =>
            navigate({ to: ".", search: detailsSearch("about") }).catch(
              () => undefined
            )
          }
        >
          Conversation details
        </DropdownMenuItem>
        <DropdownMenuItem onClick={openNewMessage}>
          <span className="flex-1">Add people</span>
          <span className={MENU_HINT}>Starts a new group</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            openChannelDialog({ kind: "edit", conversation, field: "topic" })
          }
        >
          Edit topic
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => copyConversationLink(conversation)}>
          Copy link
        </DropdownMenuItem>
        {provider === null ? null : (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => open(conversation.id)}>
              <span className="flex-1">Convert to channel</span>
              <span className={MENU_HINT}>↗ Open in {provider}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
