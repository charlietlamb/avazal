import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MailMessageFrame } from "@/components/mail/message/mail-message-frame";
import { MessageAvatar } from "@/components/mail/message/message-avatar";
import { MessageContent } from "@/components/mail/message/message-content";
import { MessageHeader } from "@/components/mail/message/message-header";
import { RecipientSummary } from "@/components/mail/message/recipient-summary";
import { useEmailDocument } from "@/mail/email/use-email-document";
import { crowdedRecipients, type Owner } from "@/mail/people";

export function MessageEntry({
  message,
  newest,
  owner,
  previous,
  recipients,
}: {
  readonly message: ThreadMessage;
  readonly newest: boolean;
  readonly owner: Owner;
  readonly previous: ThreadMessage | null;
  readonly recipients: string | null;
}) {
  const body = useEmailDocument(message.html);
  const crowded = crowdedRecipients(message, owner);
  return (
    <MailMessageFrame
      avatar={<MessageAvatar className="mt-px" message={message} />}
      data-message={message.id}
      data-newest={newest || undefined}
    >
      <MessageHeader
        body={body}
        message={message}
        owner={owner}
        recipients={crowded ? null : recipients}
      />
      {crowded ? <RecipientSummary {...crowded} /> : null}
      <MessageContent
        body={body}
        message={message}
        messageId={message.id}
        previous={previous}
      />
    </MailMessageFrame>
  );
}
