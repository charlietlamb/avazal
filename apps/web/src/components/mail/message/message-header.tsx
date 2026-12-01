import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { OriginalToggle } from "@/components/mail/message/content/original-toggle";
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
  sending,
}: {
  readonly body: EmailDocumentState;
  readonly message: ThreadMessage;
  readonly owner: Owner;
  readonly recipients: string | null;
  readonly sending: boolean;
}) {
  const context =
    recipients ??
    (isNoReply(message.fromEmail) ? message.fromEmail : senderOrg(message));
  return (
    <header className="flex h-5 shrink-0 items-baseline gap-1.5">
      <span className="max-w-3/5 shrink-0 truncate font-semibold text-ink text-message tracking-[-0.011em]">
        <MessageSender message={message} owner={owner} />
      </span>
      {context === null ? null : (
        <span
          className="min-w-0 truncate text-ink-faint text-xs leading-4"
          dir="auto"
        >
          {context}
        </span>
      )}
      <MessageStamp message={message} sending={sending} />
      <OriginalToggle body={body} />
    </header>
  );
}
