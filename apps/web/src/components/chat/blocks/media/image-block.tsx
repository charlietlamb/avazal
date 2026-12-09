import { use, useState } from "react";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BlockImage } from "@/components/chat/blocks/media/block-image";
import {
  BlockImageGallery,
  galleryImage,
} from "@/components/chat/blocks/media/block-image-gallery";
import { BlockImageLightbox } from "@/components/chat/blocks/media/block-image-lightbox";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

export function ImageBlock({ block }: BlockProps<"image">) {
  const directory = useChatDirectory();
  const gallery = use(BlockImageGallery);
  const start = gallery.findIndex((image) => image.block === block);
  const [preview, setPreview] = useState({
    index: Math.max(start, 0),
    open: false,
  });
  const image = gallery[start] ?? galleryImage(block, directory);
  const images = start < 0 && image !== null ? [image] : gallery;
  return (
    <div className="flex flex-col gap-1">
      {block.title === null ? null : (
        <span className="text-ink-muted text-xs">{block.title}</span>
      )}
      {image === null ? null : (
        <>
          <BlockImage
            alt={block.alt}
            onOpen={() => setPreview({ index: Math.max(start, 0), open: true })}
            size={block.size}
            src={image.src}
          />
          <BlockImageLightbox
            images={images}
            index={preview.index}
            onClose={() =>
              setPreview((current) => ({ ...current, open: false }))
            }
            onSelect={(index) => setPreview({ index, open: true })}
            open={preview.open}
          />
        </>
      )}
    </div>
  );
}
