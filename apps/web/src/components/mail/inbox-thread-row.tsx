import { List } from "@avazal/ui/components/list/list";
import { memo } from "react";
import { DoneActions } from "@/components/mail/done-actions";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadMailRow } from "@/components/mail/thread-mail-row";
import { rowTime } from "@/mail/mail-time";
import { rowChip } from "@/mail/row-chip";
import type { ThreadRowProps } from "@/mail/thread-row-props";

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
