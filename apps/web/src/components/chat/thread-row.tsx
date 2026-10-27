import { CountBadge } from "@avazal/ui/components/count-badge";
import {
  ListRow,
  RowLane,
  RowMark,
  RowMeta,
  RowText,
} from "@avazal/ui/components/list-row";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { speakerOf } from "@/chat/chat-directory";
import { activityTime } from "@/chat/chat-time";
import { repliesLabel, type ThreadRowModel } from "@/chat/thread-rows";
import { ActivityPlace } from "@/components/chat/activity-place";
import { ChatAvatar } from "@/components/chat/chat-avatar";
import { useChatDirectory } from "@/components/chat/chat-context";
import { CommentIcon } from "@/components/chat/chat-icons";
import { RowLink } from "@/components/chat/home/row-link";

export const ThreadRow = memo(function ThreadRow({
  row,
}: {
  readonly row: ThreadRowModel;
}) {
  const { members, now } = useChatDirectory();
  const speaker = speakerOf(row.latest.author, members);
  const unread = row.newReplies > 0;
  return (
    <ListRow>
      <RowLink label={`${speaker.name}: ${row.preview}`} to={row.target} />
      <RowMark unread={unread} />
      <ChatAvatar size="xs" speaker={speaker} />
      <RowLane
        className={cn(
          "w-30 text-label leading-4.5",
          unread ? "font-semibold text-ink" : "font-medium text-ink-secondary"
        )}
      >
        <span className="truncate">{speaker.name}</span>
      </RowLane>
      <RowLane className="w-32.5 gap-1 font-medium text-ink-faint text-xs">
        <ActivityPlace conversation={row.conversation} thread={false} />
      </RowLane>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <CommentIcon className="size-3.5 shrink-0 text-ink-subtle" />
        <RowText className={unread ? "text-ink-menu" : "text-ink-muted"}>
          {row.preview}
        </RowText>
      </span>
      <RowLane align="end" className="w-30 gap-2">
        {unread ? (
          <CountBadge className="h-4.5 leading-4" count={row.newReplies} />
        ) : null}
        <span className="truncate text-ink-subtle text-xs leading-4">
          {repliesLabel(row.replyCount)}
        </span>
      </RowLane>
      <RowMeta className="w-16">
        <time dateTime={row.at.toISOString()}>{activityTime(row.at, now)}</time>
      </RowMeta>
    </ListRow>
  );
});
