import { memo } from "react";
import { RowChip } from "@/components/mail/row-chip";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadMailRow } from "@/components/mail/thread-mail-row";
import { rowTime } from "@/mail/mail-time";
import { rowChip } from "@/mail/row-chip";
import type { ThreadRowProps } from "@/mail/thread-row-props";
import { threadPreview, toSender } from "@/mail/thread-row-text";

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
