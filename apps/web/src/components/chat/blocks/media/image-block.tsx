import { use, useState } from "react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BlockImage } from "@/components/chat/blocks/media/block-image";
import { galleryImage } from "@/components/chat/blocks/media/block-image-gallery";
import { BlockImageLightbox } from "@/components/chat/blocks/media/block-image-lightbox";
import { MessageImageGallery } from "@/components/chat/message/message-image-gallery";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ImageBlock({ block }: BlockProps<"image">) {
  const directory = useChatDirectory();
  const gallery = use(MessageImageGallery);
  const shared = gallery?.state.appImages.find(
    (image) => image.block === block
  );
  const image = shared ?? galleryImage(block, directory);
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      {block.title === null ? null : (
        <span className="text-ink-muted text-xs">{block.title}</span>
      )}
      {image === null ? null : (
        <>
          <BlockImage
            alt={block.alt}
            onOpen={() => {
              if (shared === undefined) {
                setOpen(true);
              } else {
                gallery?.actions.open(shared);
              }
            }}
            size={block.size}
            src={image.src}
          />
          {shared === undefined ? (
            <BlockImageLightbox
              images={[image]}
              index={0}
              onClose={() => setOpen(false)}
              onSelect={() => undefined}
              open={open}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
