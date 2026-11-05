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
  const { files, media } = splitAttachments(state.attachments);
  return (
    <div className="flex flex-col gap-1.5 px-2 pb-1">
      {media.length === 0 ? null : (
        <div className="flex flex-wrap gap-1.5">
          {media.map((item, index) => (
            <ComposerMediaTile
              item={item}
              key={item.attachment.id}
              onOpen={() => setOpen(index)}
            />
          ))}
        </div>
      )}
      {files.length === 0 ? null : (
        <div className="flex flex-wrap gap-1.5">
          {files.map((attachment) => (
            <ComposerFile attachment={attachment} key={attachment.id} />
          ))}
        </div>
      )}
      <ComposerMediaLightbox
        index={open !== null && open < media.length ? open : null}
        items={media}
        onClose={() => setOpen(null)}
        onIndex={setOpen}
      />
    </div>
  );
}
