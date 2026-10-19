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

export function MessageSolo({
  message,
  now,
  owner,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly owner: Owner;
}) {
  return (
    <section className="flex flex-col gap-3.5">
      <header className="flex items-center gap-2.5">
        <ContactAvatar
          email={message.fromEmail}
          name={messageSender(message)}
          owner={message.fromOwner}
          size="md"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="truncate font-medium text-[13px] text-ink leading-4">
            {senderLabel(message)}
            <span className="font-normal text-ink-faint">
              {message.fromOwner ? "" : ` · ${message.fromEmail}`}
            </span>
          </span>
          <span className="truncate text-ink-faint text-xs leading-4">
            {recipientsLine(message, owner)}
          </span>
        </div>
        <time
          className="shrink-0 text-ink-muted text-xs leading-4"
          dateTime={message.sentAt.toISOString()}
        >
          {messageTime(message.sentAt, now)}
        </time>
      </header>
      <div className="flex flex-col gap-2.5 pl-[38px]">
        <MessageBody text={message.text} />
      </div>
    </section>
  );
}
