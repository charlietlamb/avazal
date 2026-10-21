import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import { collapsedTime } from "@/mail/mail-time";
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
  const image = useContactPhoto(message.fromEmail);
  return (
    <button
      className="group/row flex h-6 w-full shrink-0 cursor-pointer items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      data-design="message-row"
      data-message={message.id}
      onClick={onOpen}
      type="button"
    >
      <ContactAvatar
        className="rounded-[3px]"
        email={message.fromEmail}
        image={image}
        name={messageSender(message)}
        owner={message.fromOwner}
        size="xs"
      />
      <span
        className="w-26 shrink-0 truncate font-medium text-[13px] text-ink-muted leading-4 group-hover/row:text-ink-secondary"
        dir="auto"
      >
        {senderLabel(message)}
      </span>
      <span
        className="min-w-0 flex-1 truncate text-[13px] text-ink-subtle leading-4"
        dir="auto"
      >
        {firstLine(message.text)}
      </span>
      <time
        className="shrink-0 text-ink-subtle text-xs leading-4"
        dateTime={message.sentAt.toISOString()}
      >
        {collapsedTime(message.sentAt, now)}
      </time>
    </button>
  );
}
