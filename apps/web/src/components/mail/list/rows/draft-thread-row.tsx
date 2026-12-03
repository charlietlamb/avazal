import { memo } from "react";
import { RowChip } from "@/components/mail/list/rows/row-chip";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadMailRow } from "@/components/mail/list/rows/thread-mail-row";
import { rowChip } from "@/mail/list/row-chip";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import type { ThreadRowProps } from "@/mail/threads/thread-row-props";

export const DraftThreadRow = memo(function DraftThreadRow({
  now,
  photo,
  thread,
  view,
}: ThreadRowProps) {
  return (
    <ThreadMailRow
      photo={photo}
      preview={thread.draft?.preview ?? thread.snippet}
      recipient
      thread={thread}
    >
      <RowChip chip={rowChip(thread, view)} />
      <RowTime>{clock12(thread.lastMessageAt)}</RowTime>
    </ThreadMailRow>
  );
});
