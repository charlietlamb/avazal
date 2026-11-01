import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { DeliveryFailureNotes } from "@/components/mail/delivery-failure-notes";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import { MessageStamp } from "@/components/mail/message-stamp";
import { OriginalToggle } from "@/components/mail/original-toggle";
import { ContactAvatar } from "@/contacts/contact-avatar";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import {
  messageSender,
  type Owner,
  recipientsLine,
  senderLabel,
} from "@/mail/people";
import { useEmailDocument } from "@/mail/use-email-document";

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
  const image = useContactPhoto(message.fromEmail);
  const body = useEmailDocument(message.html);
  return (
    <section
      className="-mt-0.5 flex flex-col gap-3.5"
      data-design="message"
      data-message={message.id}
      data-newest
    >
      <header
        className="flex h-4 items-center gap-2.5"
        title={recipientsLine(message, owner)}
      >
        <ContactAvatar
          className="rounded-xs"
          email={message.fromEmail}
          image={image}
          name={messageSender(message)}
          owner={message.fromOwner}
          size={16}
        />
        <span
          className="min-w-0 flex-1 truncate font-medium text-ink text-label leading-4"
          dir="auto"
        >
          {senderLabel(message)}
        </span>
        <OriginalToggle body={body} />
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <div className="flex flex-col gap-2.5 pl-6.5">
        <MessageBody body={body} message={message} reserve="estimate" />
        <MessageAttachments
          attachments={message.attachments}
          messageId={sending ? null : message.id}
        />
        <DeliveryFailureNotes failures={message.deliveryFailures} />
      </div>
    </section>
  );
}
