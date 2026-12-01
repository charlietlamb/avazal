import { useState } from "react";
import { AttachmentImage } from "@/components/mail/attachments/attachment-image";
import type { PlacedAttachment } from "@/mail/reader/attachment-groups";

const TILES = 4;

export function AttachmentImages({
  images,
  messageId,
}: {
  readonly images: readonly PlacedAttachment[];
  readonly messageId: string | null;
}) {
  const [showAll, setShowAll] = useState(false);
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
