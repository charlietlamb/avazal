import { Badge } from "@avazal/ui/components/badge/badge";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { cn } from "@avazal/ui/lib/utils";
import {
  conversationTitle,
  isDirect,
  speakerOf,
} from "@/chat/directory/chat-directory";
import type { ThreadRowModel } from "@/chat/messages/thread-rows";
import type { ShownActivityTab } from "@/chat/view/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { ChatAvatar } from "@/components/chat/members/chat-avatar";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { usePaneId } from "@/panes/pane-context";

export function ActivityThreadRow({
  active,
  row,
  tab,
}: {
  readonly active: boolean;
  readonly row: ThreadRowModel;
  readonly tab: ShownActivityTab;
}) {
  const { members } = useChatDirectory();
  const inPane = usePaneId() !== null;
  const unread = row.newReplies > 0;
  const place =
    row.conversation === null
      ? null
      : conversationTitle(row.conversation, members);
  return (
    <SidebarItem.Button
      active={active}
      className={cn("h-7", unread && "font-semibold text-ink")}
      render={
        <ChatLink
          title={place === null ? undefined : `Thread in ${place}`}
          to={inPane ? row.target : { kind: "activity", tab, ...row.thread }}
        />
      }
    >
      <ChatAvatar
        className="rounded-xs text-2xs"
        size="row"
        speaker={speakerOf(row.latest.author, members)}
      />
      <SidebarItem.Label>{row.title}</SidebarItem.Label>
      {place === null || row.conversation === null ? null : (
        <span className="max-w-20 shrink-0 truncate font-normal text-2xs text-ink-faint">
          {isDirect(row.conversation) ? place : `#${place}`}
        </span>
      )}
      <SidebarItem.Slot variant="count">
        {unread ? <Badge variant="tally">{row.newReplies}</Badge> : null}
      </SidebarItem.Slot>
    </SidebarItem.Button>
  );
}
