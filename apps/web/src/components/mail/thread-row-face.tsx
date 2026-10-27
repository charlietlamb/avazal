import type { ThreadRow } from "@avazal/schema/mail-ai";
import { List } from "@avazal/ui/components/list";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { threadSender, threadSubject } from "@/mail/thread-row-text";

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
        className="rounded-tile"
        email={thread.fromEmail}
        image={photo}
        name={threadSender(thread)}
        size="row"
      />
      <span
        className={cn(
          "w-40 shrink-0 truncate text-label leading-4",
          thread.unread ? "font-semibold" : "font-medium",
          tone
        )}
        dir="auto"
      >
        {sender}
      </span>
      <span className="flex min-w-0 flex-1 gap-1.5 overflow-clip">
        <span
          className={cn(
            "shrink-0 font-medium text-label leading-4",
            thread.subject ? tone : "text-ink-subtle"
          )}
          dir="auto"
        >
          {threadSubject(thread)}
        </span>
        <List.Text className="text-ink-faint leading-4" dir="auto">
          {preview}
        </List.Text>
      </span>
    </>
  );
}
