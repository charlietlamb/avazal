import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { MessageHtml } from "@/components/mail/message-html";
import { MessagePlain } from "@/components/mail/message-plain";

export function MessageBody({ message }: { readonly message: ThreadMessage }) {
  return message.html === null ? (
    <MessagePlain text={message.text} />
  ) : (
    <MessageHtml html={message.html} title={`Message from ${message.from}`} />
  );
}
