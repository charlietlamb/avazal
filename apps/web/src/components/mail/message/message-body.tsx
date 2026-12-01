import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MessageHtml } from "@/components/mail/message/message-html";
import { MessagePlain } from "@/components/mail/message/message-plain";
import { estimateBodyHeight } from "@/mail/email/frame-sizes";
import type { MessageText } from "@/mail/email/text/message-text";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageBody({
  body,
  message,
  parts,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly parts: MessageText;
}) {
  return message.html === null ? (
    <MessagePlain parts={parts} />
  ) : (
    <MessageHtml
      body={body}
      estimate={estimateBodyHeight(message.text)}
      id={message.id}
      title={`Message from ${message.from}`}
    />
  );
}
