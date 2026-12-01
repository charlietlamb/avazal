import type { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";
import { DownloadAllButton } from "@/components/mail/attachments/download-all-button";
import { MessageAttachment } from "@/components/mail/attachments/message-attachment";
import { attachmentGroups } from "@/mail/reader/attachment-groups";

export function MessageAttachments({
  attachments,
  messageId,
}: {
  readonly attachments: readonly ReceivedAttachment[];
  readonly messageId: string | null;
}) {
  const { all, files } = attachmentGroups(attachments);
  return (
    <>
      {files.length === 0 ? null : (
        <ul aria-label="Attachments" className="contents">
          {files.map(({ attachment, index }) => (
            <MessageAttachment
              attachment={attachment}
              index={index}
              key={`${index}:${attachment.filename}`}
              messageId={messageId}
            />
          ))}
        </ul>
      )}
      {all.length > 1 && messageId !== null ? (
        <DownloadAllButton all={all} messageId={messageId} />
      ) : null}
    </>
  );
}
