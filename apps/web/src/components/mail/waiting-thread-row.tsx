import { List } from "@avazal/ui/components/list/list";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { DoneActions } from "@/components/mail/done-actions";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadMailRow } from "@/components/mail/thread-mail-row";
import { rowChip, waitingElapsed, waitingTone } from "@/mail/row-chip";
import type { ThreadRowProps } from "@/mail/thread-row-props";
import { threadSender } from "@/mail/thread-row-text";

export const WaitingThreadRow = memo(function WaitingThreadRow({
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
      sender={threadSender(thread)}
      thread={thread}
    >
      <RowChip chip={rowChip(thread, view, labels, now)} />
      <List.Swap>
        <RowTime
          className={cn(
            waitingTone(thread, now) === "attention" && "text-attention"
          )}
        >
          {waitingElapsed(thread, now)}
        </RowTime>
        <DoneActions id={thread.id} />
      </List.Swap>
    </ThreadMailRow>
  );
});
