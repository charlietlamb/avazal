import type { ThreadMessage } from "@avazal/schema/mail/ai";
import { cn } from "@avazal/ui/lib/utils";
import { DeliveryFailureNotes } from "@/components/mail/delivery-failure-notes";
import { MessageAttachments } from "@/components/mail/message-attachments";
import { MessageBody } from "@/components/mail/message-body";
import type { EmailDocumentState } from "@/mail/use-email-document";

export function MessageContent({
  body,
  className,
  message,
  reserve,
  sending,
}: {
  readonly body: EmailDocumentState;
  readonly className?: string;
  readonly message: ThreadMessage;
  readonly reserve: "estimate" | "collapse";
  readonly sending: boolean;
}) {
  return (
    <div className={cn("flex flex-col gap-2.5 pl-6.5", className)}>
      <MessageBody body={body} message={message} reserve={reserve} />
      <MessageAttachments
        attachments={message.attachments}
        messageId={sending ? null : message.id}
      />
      <DeliveryFailureNotes failures={message.deliveryFailures} />
    </div>
  );
}
