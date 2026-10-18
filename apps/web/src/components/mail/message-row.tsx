import type { Message } from "@avazal/schema/mail";
import { cn } from "@avazal/ui/lib/utils";
import { PaperclipIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { mailClient } from "@/mail/mail-queries";
import { listTime } from "@/mail/mail-time";
import { senderLabel } from "@/mail/message-people";

export function MessageRow({
  message,
  beforeDivider,
}: {
  readonly message: Message;
  readonly beforeDivider: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-10 shrink-0 items-center gap-2.5",
        !beforeDivider && "border-border border-b"
      )}
    >
      <ContactAvatar contact={message.from} />
      <span className="w-24 shrink-0 truncate font-medium text-[13px] text-ink-secondary leading-4">
        {senderLabel(message.from, mailClient.self)}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px] text-ink-faint leading-4">
        {message.snippet}
      </span>
      {message.attachments.length > 0 ? (
        <PaperclipIcon
          aria-label="Has attachments"
          className="size-[13px] shrink-0 text-ink-muted"
        />
      ) : null}
      <span className="w-12 shrink-0 text-right text-ink-faint text-xs leading-4">
        {listTime(message.sentAt, mailClient.now())}
      </span>
    </div>
  );
}
