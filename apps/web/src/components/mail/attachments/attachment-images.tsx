import type { ReceivedAttachment } from "@avazal/schema/mail/content/attachment";
import { useState } from "react";
import { AttachmentImage } from "@/components/mail/attachments/attachment-image";
import { attachmentGroups } from "@/mail/reader/attachment-groups";

const TILES = 4;

export function AttachmentImages({
  attachments,
  messageId,
}: {
  readonly attachments: readonly ReceivedAttachment[];
  readonly messageId: string | null;
}) {
  const [showAll, setShowAll] = useState(false);
  const { images } = attachmentGroups(attachments);
  if (images.length === 0) {
    return null;
  }
  const folded = !showAll && images.length > TILES;
  const shown = folded ? images.slice(0, TILES) : images;
  return (
    <ul aria-label="Images" className="mt-2.5 flex flex-wrap gap-1.5">
      {shown.map((placed, position) => (
        <AttachmentImage
          hiddenCount={
            folded && position === TILES - 1 ? images.length - TILES + 1 : 0
          }
          key={placed.index}
          messageId={messageId}
          onShowAll={() => setShowAll(true)}
          placed={placed}
        />
      ))}
    </ul>
  );
}
