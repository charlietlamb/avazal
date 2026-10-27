import { CountBadge } from "@avazal/ui/components/count-badge";
import { List } from "@avazal/ui/components/list";
import { UnreadDot } from "@avazal/ui/components/unread-dot";
import { plural } from "@avazal/ui/lib/plural";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { speakerOf } from "@/chat/chat-directory";
import { activityTime } from "@/chat/chat-time";
import type { ThreadRowModel } from "@/chat/thread-rows";
import { ActivityPlace } from "@/components/chat/activity-place";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { CommentIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

export const ThreadRow = memo(function ThreadRow({
  row,
}: {
  readonly row: ThreadRowModel;
}) {
  const { members, now } = useChatDirectory();
  const speaker = speakerOf(row.latest.author, members);
  const unread = row.newReplies > 0;
  return (
    <List.Row>
      <List.RowLink
        aria-label={`${speaker.name}: ${row.preview}`}
        render={<ChatLink to={row.target} />}
      />
      <List.Mark>{unread ? <UnreadDot /> : null}</List.Mark>
      <ChatAvatar size="xs" speaker={speaker} />
      <List.Lane
        className={cn(
          "w-30 text-label leading-4.5",
          unread ? "font-semibold text-ink" : "font-medium text-ink-secondary"
        )}
      >
        <span className="truncate">{speaker.name}</span>
      </List.Lane>
      <List.Lane className="w-32.5 gap-1 font-medium text-ink-faint text-xs">
        <ActivityPlace conversation={row.conversation} thread={false} />
      </List.Lane>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <CommentIcon className="size-3.5 shrink-0 text-ink-subtle" />
        <List.Text className={unread ? "text-ink-menu" : "text-ink-muted"}>
          {row.preview}
        </List.Text>
      </span>
      <List.Lane align="end" className="w-30 gap-2">
        {unread ? <CountBadge count={row.newReplies} /> : null}
        <span className="truncate text-ink-subtle text-xs leading-4">
          {plural(row.replyCount, "reply", "replies")}
        </span>
      </List.Lane>
      <List.Meta className="w-16">
        <time dateTime={row.at.toISOString()}>{activityTime(row.at, now)}</time>
      </List.Meta>
    </List.Row>
  );
});
