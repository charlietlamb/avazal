import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { OriginalToggle } from "@/components/mail/message/content/original-toggle";
import { MailMessageHeading } from "@/components/mail/message/mail-message-heading";
import { MessageSender } from "@/components/mail/message/message-sender";
import { MessageStamp } from "@/components/mail/message/message-stamp";
import type { EmailDocumentState } from "@/mail/email/use-email-document";
import { type Owner, senderOrg } from "@/mail/people";
import { isNoReply } from "@/mail/reader/no-reply";

export function MessageHeader({
  body,
  message,
  owner,
  recipients,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly owner: Owner;
  readonly recipients: string | null;
}) {
  const context =
    recipients ??
    (isNoReply(message.fromEmail) ? message.fromEmail : senderOrg(message));
  return (
    <MailMessageHeading
      context={context}
      sender={<MessageSender message={message} owner={owner} />}
      senderClassName="max-w-3/5 shrink-0 truncate"
    >
      <MessageStamp date={message.sentAt} />
      <OriginalToggle body={body} />
    </MailMessageHeading>
  );
}
