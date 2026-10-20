import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { PaperclipIcon } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { listTime } from "@/mail/mail-time";
import { firstLine } from "@/mail/message-text";
import { messageSender, senderLabel } from "@/mail/people";

export function MessageRow({
  message,
  now,
  onOpen,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly onOpen: () => void;
}) {
  return (
    <button
      className="flex h-10 shrink-0 cursor-pointer items-center gap-2.5 border-border border-b text-left hover:bg-selected/60"
      data-message={message.id}
      onClick={onOpen}
      type="button"
    >
      <ContactAvatar
        email={message.fromEmail}
        name={messageSender(message)}
        owner={message.fromOwner}
      />
      <span
        className="w-24 shrink-0 truncate text-left font-medium text-[13px] text-ink-secondary leading-4"
        dir="auto"
      >
        {senderLabel(message)}
      </span>
      <span
        className="min-w-0 flex-1 truncate text-left text-[13px] text-ink-faint leading-4"
        dir="auto"
      >
        {firstLine(message.text)}
      </span>
      {message.attachments.length > 0 ? (
        <PaperclipIcon
          aria-label="Has attachments"
          className="size-3.5 shrink-0 text-icon"
        />
      ) : null}
      <span className="w-12 shrink-0 text-right text-ink-faint text-xs leading-4">
        {listTime(message.sentAt, now)}
      </span>
    </button>
  );
}
