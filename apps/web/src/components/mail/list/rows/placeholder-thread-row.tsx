import type { ThreadRow } from "@avazal/schema/mail/ai";
import { List } from "@avazal/ui/components/list/list";
import { clock12 } from "@avazal/ui/lib/time/time-label";
import { cn } from "@avazal/ui/lib/utils";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadRowFace } from "@/components/mail/list/rows/thread-row-face";
import { MAIL_ROW } from "@/components/mail/shell/mail-row-style";
import { threadSender } from "@/mail/threads/thread-row-text";

export function PlaceholderThreadRow({
  className,
  thread,
}: {
  readonly className?: string;
  readonly thread: ThreadRow;
}) {
  return (
    <List.Row className={cn(MAIL_ROW, className)}>
      <ThreadRowFace
        photo={null}
        preview={thread.snippet}
        sender={threadSender(thread)}
        thread={thread}
      />
      <RowChipLane />
      <RowTime>{clock12(thread.lastMessageAt)}</RowTime>
    </List.Row>
  );
}
