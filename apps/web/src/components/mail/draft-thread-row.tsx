import { memo } from "react";
import { MailRow } from "@/components/mail/mail-row";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadRowFace } from "@/components/mail/thread-row-face";
import { rowTime } from "@/mail/mail-time";
import { rowChip } from "@/mail/row-chip";
import type { ThreadRowProps } from "@/mail/thread-row-props";
import {
  threadPreview,
  threadSender,
  threadSubject,
  toSender,
} from "@/mail/thread-row-text";

export const DraftThreadRow = memo(function DraftThreadRow({
  labels,
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  const sender =
    thread.waiting || thread.draft ? toSender(thread) : threadSender(thread);
  return (
    <MailRow
      go={{ thread: thread.id }}
      id={thread.id}
      label={`${sender}, ${threadSubject(thread)}`}
      unread={thread.unread}
    >
      <RowSquare tab={null} />
      <ThreadRowFace
        photo={photo}
        preview={thread.draft?.preview ?? threadPreview(thread)}
        sender={sender}
        thread={thread}
      />
      <RowChip chip={rowChip(thread, view, labels, now)} />
      <RowTime>{rowTime(thread.lastMessageAt, now)}</RowTime>
    </MailRow>
  );
});
