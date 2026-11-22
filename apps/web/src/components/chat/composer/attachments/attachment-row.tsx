import { DialogPresence } from "@avazal/ui/components/ui/dialog/dialog-presence";
import { useState } from "react";
import { previewUrl } from "@/chat/composer/attachments/attachment-preview";
import type { ComposerAttachment as Attachment } from "@/chat/composer/editor/composer-state";
import { AttachmentLightbox } from "@/components/chat/composer/attachments/attachment-lightbox";
import { ComposerAttachment } from "@/components/chat/composer/attachments/composer-attachment";
import { useOverflowFade } from "@/components/chat/composer/attachments/use-overflow-fade";

export function AttachmentRow({
  attachments,
}: {
  readonly attachments: readonly Attachment[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const { content, scroller } = useOverflowFade();
  const opened = attachments.find((attachment) => attachment.id === open);
  return (
    <div className="@container relative" data-attachments="">
      <div
        className="peer overflow-x-auto px-2 pb-1 [scrollbar-width:none]"
        ref={scroller}
      >
        <ul
          aria-label="Attachments"
          className="flex w-max gap-1.5"
          ref={content}
        >
          {attachments.map((attachment) => (
            <ComposerAttachment
              attachment={attachment}
              key={attachment.id}
              onOpen={() => {
                if (previewUrl(attachment.preview) !== null) {
                  setOpen(attachment.id);
                }
              }}
            />
          ))}
        </ul>
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute top-0 right-0 bottom-1 w-10 bg-linear-to-r from-transparent to-raised opacity-0 transition-opacity peer-data-more:opacity-100"
      />
      <DialogPresence value={opened}>
        {(attachment) => (
          <AttachmentLightbox
            attachment={attachment}
            onClose={() => setOpen(null)}
          />
        )}
      </DialogPresence>
    </div>
  );
}
