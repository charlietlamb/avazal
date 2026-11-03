import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { MessageAvatar } from "@/components/mail/message-avatar";
import { MessageContent } from "@/components/mail/message-content";
import { MessageStamp } from "@/components/mail/message-stamp";
import { OriginalToggle } from "@/components/mail/original-toggle";
import { type Owner, recipientsLine, senderLabel } from "@/mail/people";
import { useEmailDocument } from "@/mail/use-email-document";

export function MessageSolo({
  message,
  now,
  owner,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
}) {
  const body = useEmailDocument(message.html);
  return (
    <section
      className="-mt-0.5 flex flex-col gap-3.5"
      data-design="message"
      data-message={message.id}
      data-newest
    >
      <header
        className="flex h-4 items-center gap-2.5"
        title={recipientsLine(message, owner)}
      >
        <MessageAvatar message={message} />
        <span
          className="min-w-0 flex-1 truncate font-medium text-ink text-label leading-4"
          dir="auto"
        >
          {senderLabel(message)}
        </span>
        <OriginalToggle body={body} />
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <MessageContent
        body={body}
        message={message}
        reserve="estimate"
        sending={sending}
      />
    </section>
  );
}
