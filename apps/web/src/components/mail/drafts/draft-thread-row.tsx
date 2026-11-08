import { memo } from "react";
import { RowChip } from "@/components/mail/list/rows/row-chip";
import { RowSquare } from "@/components/mail/list/rows/row-square";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadMailRow } from "@/components/mail/list/rows/thread-mail-row";
import { rowChip } from "@/mail/list/row-chip";
import { rowTime } from "@/mail/mail-time";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";
import { threadPreview, toSender } from "@/mail/threads/thread-row-text";

export const DraftThreadRow = memo(function DraftThreadRow({
  labels,
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  return (
    <ThreadMailRow
      leading={<RowSquare tab={null} />}
      photo={photo}
      preview={thread.draft?.preview ?? threadPreview(thread)}
      sender={thread.draft ? toSender(thread) : undefined}
      thread={thread}
    >
      <RowChip chip={rowChip(thread, view, labels, now)} />
      <RowTime>{rowTime(thread.lastMessageAt, now)}</RowTime>
    </ThreadMailRow>
  );
});
