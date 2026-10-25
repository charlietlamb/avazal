import type { SidebarRow } from "@avazal/schema/chat-api";
import {
  SidebarMenuButton,
  SidebarMenuItem,
} from "@avazal/ui/components/ui/sidebar-menu";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import {
  conversationSpeaker,
  conversationTitle,
  isDirect,
} from "@/chat/chat-directory";
import { sidebarTime } from "@/chat/chat-time";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { ChatLink } from "@/components/chat/chat-link";
import { ConversationIcon } from "@/components/chat/conversation-icon";
import { SIDEBAR_ITEM } from "@/components/mail/sidebar-nav-item";

const COUNT = "font-normal text-2xs text-ink-faint tabular-nums leading-3.5";

export const ChatSidebarRow = memo(function ChatSidebarRow({
  active,
  row,
}: {
  readonly active: boolean;
  readonly row: SidebarRow;
}) {
  const { me, members, now } = useChatDirectory();
  const { conversation } = row;
  const unread = row.unread > 0 && !row.muted;
  const direct = isDirect(conversation);
  const speaker = conversationSpeaker(conversation, members, me);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={cn(
          SIDEBAR_ITEM,
          direct && !unread && "font-book",
          unread && "font-semibold text-ink",
          row.muted && "opacity-60"
        )}
        isActive={active}
        render={
          <ChatLink
            to={{
              kind: "conversation",
              conversationId: conversation.id,
              threadId: null,
            }}
          />
        }
      >
        {speaker === null ? (
          <span className="flex w-3.5 shrink-0 justify-center">
            <ConversationIcon conversation={conversation} />
          </span>
        ) : (
          <ChatAvatar className="rounded-xs" size="xs" speaker={speaker} />
        )}
        <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
          <span className="truncate">
            {conversationTitle(conversation, members)}
          </span>
          {conversation.kind === "self" ? (
            <span className="font-normal text-ink-faint text-xs">you</span>
          ) : null}
        </span>
        {direct ? (
          <span className={cn(COUNT, "w-7 shrink-0 truncate text-right")}>
            {conversation.latestMessageAt === null
              ? ""
              : sidebarTime(conversation.latestMessageAt, now)}
          </span>
        ) : (
          <span className={cn(COUNT, unread ? "visible" : "invisible")}>
            {row.mentions || row.unread}
          </span>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
});
