import { List } from "@avazal/ui/components/list/list";
import { memo } from "react";
import { DoneActions } from "@/components/mail/labels/done-actions";
import { RowChip } from "@/components/mail/list/rows/row-chip";
import { RowSquare } from "@/components/mail/list/rows/row-square";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadMailRow } from "@/components/mail/list/rows/thread-mail-row";
import { rowChip } from "@/mail/list/row-chip";
import { rowTime } from "@/mail/mail-time";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";

export const InboxThreadRow = memo(function InboxThreadRow({
  labels,
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  return (
    <ThreadMailRow
      leading={<RowSquare tab={thread.tab} />}
      photo={photo}
      thread={thread}
    >
      <RowChip chip={rowChip(thread, view, labels, now)} />
      <List.Swap>
        <RowTime>{rowTime(thread.lastMessageAt, now)}</RowTime>
        <DoneActions id={thread.id} />
      </List.Swap>
    </ThreadMailRow>
  );
});
