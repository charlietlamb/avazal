import { DownloadAllButton } from "@/components/mail/attachments/download-all-button";
import { MessageAttachment } from "@/components/mail/attachments/message-attachment";
import type { PlacedAttachment } from "@/mail/reader/attachment-groups";

export function MessageAttachments({
  all,
  files,
  messageId,
}: {
  readonly all: readonly PlacedAttachment[];
  readonly files: readonly PlacedAttachment[];
  readonly messageId: string | null;
}) {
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
