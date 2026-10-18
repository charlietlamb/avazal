import type { Message } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import { mailClient } from "@/mail/mail-queries";
import { messageTime } from "@/mail/mail-time";
import { expandedRecipients, senderLabel } from "@/mail/message-people";

export function MessageExpanded({
  message,
  afterDivider,
}: {
  readonly message: Message;
  readonly afterDivider: boolean;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-3 pb-[18px]",
        afterDivider ? "pt-3" : "pt-[14px]"
      )}
    >
      <header className="flex items-center gap-2.5">
        <ContactAvatar contact={message.from} />
        <span className="font-medium text-[13px] text-ink leading-4">
          {senderLabel(message.from, mailClient.self)}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
          {expandedRecipients(message, mailClient.self)}
        </span>
        <time className="shrink-0 text-ink-muted text-xs leading-4">
          {messageTime(message.sentAt, mailClient.now())}
        </time>
      </header>
      <div className="flex flex-col gap-2.5 pl-[30px]">
        <MessageBody message={message} />
        <MessageAttachments attachments={message.attachments} />
      </div>
    </section>
  );
}
