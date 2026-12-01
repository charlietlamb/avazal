import type { ThreadRow } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { ToName } from "@/components/mail/list/rows/to-name";
import { RowFace } from "@/components/mail/row-face/row-face";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";

export function ThreadRowFace({
  photo,
  preview,
  recipient = false,
  sender,
  thread,
}: {
  readonly photo: string | null;
  readonly preview: string;
  readonly recipient?: boolean;
  readonly sender: string;
  readonly thread: ThreadRow;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-muted";
  const Name = recipient ? ToName : RowFace.Name;
  return (
    <>
      <ContactAvatar
        className="rounded-item font-semibold"
        email={thread.fromEmail}
        image={photo}
        name={threadSender(thread)}
        size={20}
      />
      <Name
        className={cn(thread.unread ? "font-semibold" : "font-medium", tone)}
        dir="auto"
      >
        {sender}
      </Name>
      <RowFace.Summary>
        <RowFace.Subject
          className={thread.subject ? tone : "text-ink-subtle"}
          dir="auto"
        >
          {threadSubject(thread)}
        </RowFace.Subject>
        <RowFace.Preview
          className={thread.unread ? "text-ink-faint" : undefined}
          dir="auto"
        >
          {preview}
        </RowFace.Preview>
      </RowFace.Summary>
    </>
  );
}
