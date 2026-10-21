import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { DeliveryFailureNotes } from "@/components/mail/delivery-failure-notes";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import { MessageStamp } from "@/components/mail/message-stamp";
import { useContactPhoto } from "@/contacts/use-contact-photo";
import {
  messageSender,
  type Owner,
  recipientsLine,
  senderLabel,
} from "@/mail/people";

const COLLAPSED_WHILE_MEASURING =
  "has-[[data-measuring=collapse]]:invisible has-[[data-measuring=collapse]]:absolute has-[[data-measuring=collapse]]:inset-x-0 has-[[data-measuring=collapse]]:top-[26px]";

export function MessageExpanded({
  message,
  newest,
  now,
  owner,
  onCollapse,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly newest: boolean;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
  readonly onCollapse?: () => void;
}) {
  const image = useContactPhoto(message.fromEmail);
  return (
    <section
      className="relative mt-1 flex flex-col gap-2.5 has-[[data-measuring=collapse]]:gap-0"
      data-design="message"
      data-message={message.id}
      data-newest={newest || undefined}
    >
      <header
        className="flex h-4 shrink-0 items-center gap-2.5"
        title={recipientsLine(message, owner)}
      >
        <ContactAvatar
          className="rounded-[3px]"
          email={message.fromEmail}
          image={image}
          name={messageSender(message)}
          owner={message.fromOwner}
          size="xs"
        />
        <button
          className="min-w-0 flex-1 truncate text-left font-medium text-[13px] text-ink leading-4 disabled:cursor-default"
          dir="auto"
          disabled={!onCollapse}
          onClick={onCollapse}
          type="button"
        >
          {senderLabel(message)}
        </button>
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <div
        className={cn(
          "flex flex-col gap-2.5 pl-6.5",
          COLLAPSED_WHILE_MEASURING
        )}
      >
        <MessageBody
          message={message}
          reserve={newest ? "estimate" : "collapse"}
        />
        <MessageAttachments
          attachments={message.attachments}
          messageId={sending ? null : message.id}
        />
        <DeliveryFailureNotes failures={message.deliveryFailures} />
      </div>
    </section>
  );
}
