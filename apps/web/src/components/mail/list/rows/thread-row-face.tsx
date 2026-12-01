import type { ThreadRow } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { RowFace } from "@/components/mail/row-face/row-face";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { threadSender, threadSubject } from "@/mail/threads/thread-row-text";

export function ThreadRowFace({
  photo,
  preview,
  sender,
  thread,
}: {
  readonly photo: string | null;
  readonly preview: string;
  readonly sender: string;
  readonly thread: ThreadRow;
}) {
  const tone = thread.unread ? "text-ink" : "text-ink-muted";
  return (
    <>
      <ContactAvatar
        className="rounded-item font-semibold"
        email={thread.fromEmail}
        image={photo}
        name={threadSender(thread)}
        size={20}
      />
      <RowFace.Name
        className={cn(thread.unread ? "font-semibold" : "font-medium", tone)}
        dir="auto"
      >
        {sender}
      </RowFace.Name>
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
