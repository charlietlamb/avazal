import type { ThreadRow } from "@avazal/schema/mail/ai";
import { List } from "@avazal/ui/components/list/list";
import { RescueDot } from "@/components/mail/rescue-dot";
import { RowSquare } from "@/components/mail/row-square";
import { RowTime } from "@/components/mail/row-time";
import { ThreadRowFace } from "@/components/mail/thread-row-face";
import { isWaitingView } from "@/mail/list-items";
import { rowTime } from "@/mail/mail-time";
import { isInFolder, type MailView } from "@/mail/mail-view";
import { waitingElapsed } from "@/mail/row-chip";
import { threadSender } from "@/mail/thread-row-text";

const PLACEHOLDER_NOW = new Date(0);

export function PlaceholderThreadRow({
  thread,
  view,
}: {
  readonly thread: ThreadRow;
  readonly view: MailView;
}) {
  return (
    <List.Row>
      {isInFolder(view, "rescue") ? (
        <RescueDot unread={false} />
      ) : (
        <RowSquare tab={null} />
      )}
      <ThreadRowFace
        photo={null}
        preview={thread.snippet}
        sender={threadSender(thread)}
        thread={thread}
      />
      <RowTime>
        {isWaitingView(view)
          ? waitingElapsed(thread, PLACEHOLDER_NOW)
          : rowTime(thread.lastMessageAt, PLACEHOLDER_NOW)}
      </RowTime>
    </List.Row>
  );
}
