import type { ThreadRow } from "@avazal/schema/mail/ai";
import { List } from "@avazal/ui/components/list/list";
import { RowChipLane } from "@/components/mail/list/rows/row-chip-lane";
import { RowTime } from "@/components/mail/list/rows/row-time";
import { ThreadRowFace } from "@/components/mail/list/rows/thread-row-face";
import { MAIL_ROW } from "@/components/mail/shell/mail-row-style";
import { rowTime } from "@/mail/mail-time";
import { threadSender } from "@/mail/threads/thread-row-text";

const PLACEHOLDER_NOW = new Date(0);

export function PlaceholderThreadRow({
  thread,
}: {
  readonly thread: ThreadRow;
}) {
  return (
    <List.Row className={MAIL_ROW}>
      <ThreadRowFace
        photo={null}
        preview={thread.snippet}
        sender={threadSender(thread)}
        thread={thread}
      />
      <RowChipLane />
      <RowTime>{rowTime(thread.lastMessageAt, PLACEHOLDER_NOW)}</RowTime>
    </List.Row>
  );
}
