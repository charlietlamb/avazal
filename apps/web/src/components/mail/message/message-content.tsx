import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MessageAttachments } from "@/components/mail/attachments/message-attachments";
import { QuotedText } from "@/components/mail/message/content/quoted-text";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import { MessageBody } from "@/components/mail/message/message-body";
import { MessageExtras } from "@/components/mail/message/message-extras";
import { splitMessageText } from "@/mail/email/text/message-text";
import { useMessageQuote } from "@/mail/email/text/use-message-quote";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageContent({
  body,
  message,
  sending,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly sending: boolean;
}) {
  const parts = splitMessageText(message.text);
  const quote = useMessageQuote({
    document: body,
    html: message.html !== null,
    quoted: parts.quoted,
  });
  return (
    <div className="flex max-w-170 min-w-0 flex-col pt-0.5">
      <MessageBody body={body} message={message} parts={parts} />
      <MessageExtras>
        <MessageAttachments
          attachments={message.attachments}
          messageId={sending ? null : message.id}
        />
        {quote.available ? (
          <QuotedToggle onToggle={quote.toggle} shown={quote.shown} />
        ) : null}
      </MessageExtras>
      {quote.shown && quote.text !== null ? (
        <QuotedText text={quote.text} />
      ) : null}
    </div>
  );
}
