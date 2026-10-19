import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { MessageHtml } from "@/components/mail/message-html";
import { MessagePlain } from "@/components/mail/message-plain";
import { estimateBodyHeight } from "@/mail/frame-sizes";

export function MessageBody({
  message,
  reserve,
}: {
  readonly message: ThreadMessage;
  readonly reserve: "estimate" | "collapse";
}) {
  return message.html === null ? (
    <MessagePlain text={message.text} />
  ) : (
    <MessageHtml
      html={message.html}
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
