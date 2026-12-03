import { List } from "@avazal/ui/components/list/list";
import { memo } from "react";
import { DoneActions } from "@/components/mail/list/done-actions";
import { RowChip } from "@/components/mail/list/rows/row-chip";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadMailRow } from "@/components/mail/list/rows/thread-mail-row";
import { rowChip } from "@/mail/list/row-chip";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { isInFolder } from "@/mail/state/mail-view";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";

export const InboxThreadRow = memo(function InboxThreadRow({
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  return (
    <ThreadMailRow
      photo={photo}
      recipient={isInFolder(view, "sent")}
      thread={thread}
    >
      <RowChip chip={rowChip(thread, view)} />
      <List.Swap>
        <RowTime>{clock12(thread.lastMessageAt)}</RowTime>
        <DoneActions id={thread.id} />
      </List.Swap>
    </ThreadMailRow>
  );
});
