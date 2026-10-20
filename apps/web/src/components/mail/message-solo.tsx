import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { DeliveryFailureNotes } from "@/components/mail/delivery-failure-notes";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import { MessageStamp } from "@/components/mail/message-stamp";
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
  sending,
}: {
  readonly message: ThreadMessage;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
}) {
  return (
    <section
      className="flex flex-col gap-3.5"
      data-message={message.id}
      data-newest
    >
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
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <div className="flex flex-col gap-2.5 pl-[38px]">
        <MessageBody message={message} reserve="estimate" />
        <MessageAttachments
          attachments={message.attachments}
          messageId={sending ? null : message.id}
        />
        <DeliveryFailureNotes failures={message.deliveryFailures} />
      </div>
    </section>
  );
}
