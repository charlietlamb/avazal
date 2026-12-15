import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { AttachmentImages } from "@/components/mail/attachments/attachment-images";
import { MessageAttachments } from "@/components/mail/attachments/message-attachments";
import { QuotedText } from "@/components/mail/message/content/quoted-text";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import { MailMessageBody } from "@/components/mail/message/mail-message-body";
import { MessageBody } from "@/components/mail/message/message-body";
import { MessageExtras } from "@/components/mail/message/message-extras";
import { splitMessageText } from "@/mail/email/text/message-text";
import { useMessageQuote } from "@/mail/email/text/use-message-quote";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageContent({
  body,
  message,
  previous,
  messageId,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly previous: ThreadMessage | null;
  readonly messageId: string | null;
}) {
  const parts = splitMessageText(message.text);
  const quote = useMessageQuote({
    document: body,
    html: message.html !== null,
    quoted: parts.quoted,
  });
  const quotedShown = quote.shown && quote.text !== null;
  return (
    <MailMessageBody>
      <MessageBody body={body} message={message} parts={parts} />
      <AttachmentImages
        attachments={message.attachments}
        messageId={messageId}
      />
      <MessageExtras>
        <MessageAttachments
          attachments={message.attachments}
          messageId={messageId}
        />
        {quote.available && !quotedShown ? (
          <QuotedToggle onToggle={quote.toggle} shown={quote.shown} />
        ) : null}
      </MessageExtras>
      {quotedShown && quote.text !== null ? (
        <QuotedText from={previous} onHide={quote.toggle} text={quote.text} />
      ) : null}
    </MailMessageBody>
  );
}
