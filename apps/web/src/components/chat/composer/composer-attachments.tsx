import { useState } from "react";
import { splitAttachments } from "@/chat/composer/composer-media";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerFile } from "@/components/chat/composer/composer-file";
import { ComposerMediaLightbox } from "@/components/chat/composer/composer-media-lightbox";
import { ComposerMediaTile } from "@/components/chat/composer/composer-media-tile";

export function ComposerAttachments() {
  const { state } = useComposer();
  const [open, setOpen] = useState<number | null>(null);
  if (state.attachments.length === 0) {
    return null;
  }
  const { media } = splitAttachments(state.attachments);
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-2 pb-1">
      {state.attachments.map((attachment) => {
        const index = media.findIndex(
          (item) => item.attachment.id === attachment.id
        );
        const item = media[index];
        return item === undefined ? (
          <ComposerFile
            attachment={attachment}
            className="self-center"
            key={attachment.id}
          />
        ) : (
          <ComposerMediaTile
            item={item}
            key={attachment.id}
            onOpen={() => setOpen(index)}
          />
        );
      })}
      <ComposerMediaLightbox
        index={open !== null && open < media.length ? open : null}
        items={media}
        onClose={() => setOpen(null)}
        onIndex={setOpen}
      />
    </div>
  );
}
