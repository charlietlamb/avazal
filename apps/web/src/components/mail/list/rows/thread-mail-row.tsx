import type { ThreadRow } from "@avazal/schema/mail/ai";
import type { ReactNode } from "react";
import { ThreadRowFace } from "@/components/mail/list/rows/thread-row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";

export function ThreadMailRow({
  children,
  photo,
  preview,
  recipient = false,
  thread,
}: {
  readonly children: ReactNode;
  readonly photo: string | null;
  readonly preview?: string;
  readonly recipient?: boolean;
  readonly thread: ThreadRow;
}) {
  const name = threadSender(thread);
  return (
    <MailRow
      go={{ thread: thread.id }}
      id={thread.id}
      label={`${recipient ? "To " : ""}${name}, ${threadSubject(thread)}`}
      unread={thread.unread}
    >
      <ThreadRowFace
        photo={photo}
        preview={preview ?? thread.snippet}
        recipient={recipient}
        sender={name}
        thread={thread}
      />
      {children}
    </MailRow>
  );
}
