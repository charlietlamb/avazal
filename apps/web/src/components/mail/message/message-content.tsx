import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { AttachmentImages } from "@/components/mail/attachments/attachment-images";
import { MessageAttachments } from "@/components/mail/attachments/message-attachments";
import { QuotedText } from "@/components/mail/message/content/quoted-text";
import { QuotedToggle } from "@/components/mail/message/content/quoted-toggle";
import { MessageBody } from "@/components/mail/message/message-body";
import { MessageExtras } from "@/components/mail/message/message-extras";
import { splitMessageText } from "@/mail/email/text/message-text";
import { useMessageQuote } from "@/mail/email/text/use-message-quote";
import type { EmailDocumentState } from "@/mail/email/use-email-document";
import { attachmentGroups } from "@/mail/reader/attachment-groups";

export function MessageContent({
  body,
  message,
  previous,
  sending,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly previous: ThreadMessage | null;
  readonly sending: boolean;
}) {
  const parts = splitMessageText(message.text);
  const quote = useMessageQuote({
    document: body,
    html: message.html !== null,
    quoted: parts.quoted,
  });
  const { all, files, images } = attachmentGroups(message.attachments);
  const messageId = sending ? null : message.id;
  const quotedShown = quote.shown && quote.text !== null;
  return (
    <div className="flex min-w-0 max-w-170 flex-col pt-0.5">
      <MessageBody body={body} message={message} parts={parts} />
      <AttachmentImages images={images} messageId={messageId} />
      <MessageExtras>
        <MessageAttachments all={all} files={files} messageId={messageId} />
        {quote.available && !quotedShown ? (
          <QuotedToggle onToggle={quote.toggle} shown={quote.shown} />
        ) : null}
      </MessageExtras>
      {quotedShown && quote.text !== null ? (
        <QuotedText from={previous} onHide={quote.toggle} text={quote.text} />
      ) : null}
    </div>
  );
}
