import type { ThreadRow } from "@avazal/schema/mail/ai";
import type { ReactNode } from "react";
import { MailRow } from "@/components/mail/mail-row";
import { ThreadRowFace } from "@/components/mail/thread-row-face";
import {
  rowSender,
  threadPreview,
  threadSubject,
} from "@/mail/thread-row-text";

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
  const name = sender ?? rowSender(thread);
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
        preview={preview ?? threadPreview(thread)}
        sender={name}
        thread={thread}
      />
      {children}
    </MailRow>
  );
}
