import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MessageContent } from "@/components/mail/message/message-content";
import { MessageHeader } from "@/components/mail/message/message-header";
import { useEmailDocument } from "@/mail/email/use-email-document";
import { type Owner, senderLabel } from "@/mail/people";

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
      <MessageHeader
        body={body}
        message={message}
        now={now}
        owner={owner}
        sending={sending}
      >
        <span
          className="min-w-0 flex-1 truncate font-medium text-ink text-label leading-4"
          dir="auto"
        >
          {senderLabel(message)}
        </span>
      </MessageHeader>
      <MessageContent
        body={body}
        message={message}
        reserve="estimate"
        sending={sending}
      />
    </section>
  );
}
