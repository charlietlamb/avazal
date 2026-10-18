import type { Attachment } from "@avazal/schema/mail";
import { AttachmentCard } from "@/components/mail/attachment-card";

export function MessageAttachments({
  attachments,
}: {
  readonly attachments: readonly Attachment[];
}) {
  if (attachments.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((attachment) => (
        <AttachmentCard attachment={attachment} key={attachment.name} />
      ))}
    </div>
  );
}
