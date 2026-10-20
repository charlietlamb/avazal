import type { ReceivedAttachment } from "@avazal/schema/attachment";
import { MessageAttachment } from "@/components/mail/message-attachment";

export function MessageAttachments({
  attachments,
  messageId,
}: {
  readonly attachments: readonly ReceivedAttachment[];
  readonly messageId: string | null;
}) {
  if (attachments.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Attachments" className="flex flex-wrap gap-2 pt-1">
      {attachments.map((attachment, index) => (
        <MessageAttachment
          attachment={attachment}
          index={index}
          key={`${index}:${attachment.filename}`}
          messageId={messageId}
        />
      ))}
    </ul>
  );
}
