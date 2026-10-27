import { List } from "@avazal/ui/components/list";
import { cn } from "@avazal/ui/lib/utils";
import { memo } from "react";
import { DoneActions } from "@/components/mail/done-actions";
import { MailRow } from "@/components/mail/mail-row";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadRowFace } from "@/components/mail/thread-row-face";
import { rowChip, waitingElapsed, waitingTone } from "@/mail/row-chip";
import type { ThreadRowProps } from "@/mail/thread-row-props";
import {
  threadPreview,
  threadSender,
  threadSubject,
} from "@/mail/thread-row-text";

export const WaitingThreadRow = memo(function WaitingThreadRow({
  labels,
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  const sender = threadSender(thread);
  return (
    <MailRow
      go={{ thread: thread.id }}
      id={thread.id}
      label={`${sender}, ${threadSubject(thread)}`}
      unread={thread.unread}
    >
      <RowSquare tab={thread.tab} />
      <ThreadRowFace
        photo={photo}
        preview={threadPreview(thread)}
        sender={sender}
        thread={thread}
      />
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
    </MailRow>
  );
});
