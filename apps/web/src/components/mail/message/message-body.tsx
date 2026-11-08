import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { MessageHtml } from "@/components/mail/message/message-html";
import { MessagePlain } from "@/components/mail/message/message-plain";
import { estimateBodyHeight } from "@/mail/email/frame-sizes";
import type { EmailDocumentState } from "@/mail/email/use-email-document";

export function MessageBody({
  body,
  message,
  reserve,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly reserve: "estimate" | "collapse";
}) {
  return message.html === null ? (
    <MessagePlain text={message.text} />
  ) : (
    <MessageHtml
      body={body}
      id={message.id}
      reserve={
        reserve === "estimate"
          ? { kind: "estimate", height: estimateBodyHeight(message.text) }
          : { kind: "collapse" }
      }
      title={`Message from ${message.from}`}
    />
  );
}
