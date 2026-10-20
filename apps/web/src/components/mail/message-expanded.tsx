import type { ThreadMessage } from "@avazal/schema/mail-ai";
import { cn } from "@avazal/ui/lib/utils";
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

const COLLAPSED_WHILE_MEASURING =
  "has-[[data-measuring=collapse]]:invisible has-[[data-measuring=collapse]]:absolute has-[[data-measuring=collapse]]:inset-x-0 has-[[data-measuring=collapse]]:top-[39px]";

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
  return (
    <section
      className="relative flex flex-col gap-[7px] pb-[18px] has-[[data-measuring=collapse]]:pb-0"
      data-message={message.id}
      data-newest={newest || undefined}
    >
      <header className="flex h-[39px] shrink-0 items-center gap-2.5">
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
        <MessageStamp message={message} now={now} sending={sending} />
      </header>
      <div
        className={cn(
          "flex flex-col gap-2.5 pl-[30px]",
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
