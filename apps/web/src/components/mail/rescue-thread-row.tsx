import { List } from "@avazal/ui/components/list";
import { memo } from "react";
import { MailRow } from "@/components/mail/mail-row";
import { NotSpamAction } from "@/components/mail/not-spam-action";
import { RescueDot } from "@/components/mail/rescue-dot";
import { RowTime } from "@/components/mail/row-time";
import { ThreadRowFace } from "@/components/mail/thread-row-face";
import { rowTime } from "@/mail/mail-time";
import type { ThreadRowProps } from "@/mail/thread-row-props";
import {
  threadPreview,
  threadSender,
  threadSubject,
  toSender,
} from "@/mail/thread-row-text";

export const RescueThreadRow = memo(function RescueThreadRow({
  now,
  photo,
  thread,
}: ThreadRowProps) {
  const sender = thread.waiting ? toSender(thread) : threadSender(thread);
  return (
    <MailRow
      go={{ thread: thread.id }}
      id={thread.id}
      label={`${sender}, ${threadSubject(thread)}`}
      unread={thread.unread}
    >
      <RescueDot unread={thread.unread} />
      <ThreadRowFace
        photo={photo}
        preview={threadPreview(thread)}
        sender={sender}
        thread={thread}
      />
      <List.Swap>
        <RowTime className="group-data-resting/row:hidden">
          {rowTime(thread.lastMessageAt, now)}
        </RowTime>
        <NotSpamAction id={thread.id} />
      </List.Swap>
    </MailRow>
  );
});
