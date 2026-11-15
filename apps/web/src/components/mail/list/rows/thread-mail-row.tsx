import type { ThreadRow } from "@avazal/schema/mail/ai";
import type { ReactNode } from "react";
import { ThreadRowFace } from "@/components/mail/list/rows/thread-row-face";
import { MailRow } from "@/components/mail/shell/mail-row";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";

export function ThreadMailRow({
  children,
  leading,
  photo,
  preview,
  sender,
  thread,
}: {
  readonly children: ReactNode;
  readonly leading: ReactNode;
  readonly photo: string | null;
  readonly preview?: string;
  readonly sender?: string;
  readonly thread: ThreadRow;
}) {
  const name = sender ?? threadSender(thread);
  return (
    <MailRow
      go={{ thread: thread.id }}
      id={thread.id}
      label={`${name}, ${threadSubject(thread)}`}
      unread={thread.unread}
    >
      {leading}
      <ThreadRowFace
        photo={photo}
        preview={preview ?? thread.snippet}
        sender={name}
        thread={thread}
      />
      {children}
    </MailRow>
  );
}
