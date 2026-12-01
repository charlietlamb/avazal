import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { STREAM_INSET } from "@/components/chat/message/layout/message-inset";
import { MessageAvatar } from "@/components/mail/message/message-avatar";
import { MessageContent } from "@/components/mail/message/message-content";
import { MessageHeader } from "@/components/mail/message/message-header";
import { useEmailDocument } from "@/mail/email/use-email-document";
import type { Owner } from "@/mail/people";

export function MessageEntry({
  message,
  newest,
  owner,
  recipients,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly newest: boolean;
  readonly owner: Owner;
  readonly recipients: string | null;
  readonly sending: boolean;
}) {
  const body = useEmailDocument(message.html);
  return (
    <article
      className={cn("flex gap-2", STREAM_INSET)}
      data-design="message"
      data-message={message.id}
      data-newest={newest || undefined}
    >
      <MessageAvatar message={message} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <MessageHeader
          body={body}
          message={message}
          owner={owner}
          recipients={recipients}
          sending={sending}
        />
        <MessageContent body={body} message={message} sending={sending} />
      </div>
    </article>
  );
}
