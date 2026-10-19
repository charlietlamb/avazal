import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { MessageBody } from "@/components/mail/message-body";
import { messageTime } from "@/mail/mail-time";
import {
  messageSender,
  type Owner,
  recipientsLine,
  senderLabel,
} from "@/mail/people";

export function MessageExpanded({
  message,
  now,
  owner,
  onCollapse,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly owner: Owner;
  readonly onCollapse?: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 pt-[14px] pb-[18px]">
      <header className="flex items-center gap-2.5">
        <ContactAvatar
          email={message.fromEmail}
          name={messageSender(message)}
          owner={message.fromOwner}
        />
        <button
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
          disabled={!onCollapse}
          onClick={onCollapse}
          type="button"
        >
          <span className="min-w-0 truncate font-medium text-[13px] text-ink leading-4">
            {senderLabel(message)}
          </span>
          <span className="min-w-0 flex-1 truncate text-ink-faint text-xs leading-4">
            {recipientsLine(message, owner)}
          </span>
        </button>
        <time
          className="shrink-0 text-ink-muted text-xs leading-4"
          dateTime={message.sentAt.toISOString()}
        >
          {messageTime(message.sentAt, now)}
        </time>
      </header>
      <div className="flex flex-col gap-2.5 pl-[30px]">
        <MessageBody text={message.text} />
      </div>
    </section>
  );
}
