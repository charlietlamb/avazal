import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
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

const COLLAPSED_WHILE_MEASURING =
  "has-[[data-measuring=collapse]]:invisible has-[[data-measuring=collapse]]:absolute has-[[data-measuring=collapse]]:inset-x-0 has-[[data-measuring=collapse]]:top-7.5";

export function MessageExpanded({
  message,
  newest,
  now,
  owner,
  onCollapse,
  railed = false,
  sending,
}: {
  readonly message: ThreadMessage;
  readonly newest: boolean;
  readonly now: Date;
  readonly owner: Owner;
  readonly sending: boolean;
  readonly onCollapse?: () => void;
  readonly railed?: boolean;
}) {
  const image = useContactPhoto(message.fromEmail);
  const body = useEmailDocument(message.html);
  return (
    <section
      className="relative flex flex-col gap-2.5 pt-1 has-[[data-measuring=collapse]]:gap-0"
      data-design="message"
      data-message={message.id}
      data-newest={newest || undefined}
    >
      {railed ? (
        <span
          aria-hidden
          className="absolute top-6 bottom-0 left-2 w-px -translate-x-1/2 bg-rail"
        />
      ) : null}
      <header
        className="flex h-4 shrink-0 items-center gap-2.5"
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
        <button
          className="min-w-0 flex-1 truncate text-left font-medium text-ink text-label leading-4 disabled:cursor-default"
          dir="auto"
          disabled={!onCollapse}
          onClick={onCollapse}
          type="button"
        >
          {senderLabel(message)}
        </button>
        <OriginalToggle body={body} />
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <div
        className={cn(
          "flex flex-col gap-2.5 pl-6.5",
          COLLAPSED_WHILE_MEASURING
        )}
      >
        <MessageBody
          body={body}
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
