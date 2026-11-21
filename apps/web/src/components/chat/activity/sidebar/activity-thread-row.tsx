import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import { threadView } from "@/chat/activity/activity-stops";
import { conversationTitle, speakerOf } from "@/chat/directory/chat-directory";
import type { ThreadRowModel } from "@/chat/messages/thread-rows";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ActivityThreadRow({
  active,
  row,
}: {
  readonly active: boolean;
  readonly row: ThreadRowModel;
}) {
  const { members } = useChatDirectory();
  const unread = row.newReplies > 0;
  return (
    <SidebarItem.Button
      active={active}
      className={cn("h-7", unread && "font-semibold text-ink")}
      render={
        <ChatLink
          title={
            row.conversation === null
              ? undefined
              : `Thread in ${conversationTitle(row.conversation, members)}`
          }
          to={threadView(row.thread)}
        />
      }
    >
      <ChatAvatar
        className="rounded-xs text-2xs"
        size="row"
        speaker={speakerOf(row.latest.author, members)}
      />
      <span className="flex-1 truncate">{row.preview}</span>
      <SidebarItem.Slot variant="count">
        {unread ? row.newReplies : null}
      </SidebarItem.Slot>
    </SidebarItem.Button>
  );
}
