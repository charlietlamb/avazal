import { type ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { useState } from "react";
import type { AppImageSource } from "@/chat/app-content/app-content";
import { fileUrl } from "@/chat/media/file-urls";
import type { BlockProps } from "@/components/chat/blocks/block-props";
import { BlockImage } from "@/components/chat/blocks/media/block-image";
import { BlockImageLightbox } from "@/components/chat/blocks/media/block-image-lightbox";
import { useChatDirectory } from "@/components/chat/shell/chat-context";

const imageSrc = (
  source: AppImageSource,
  workspaceId: ChatWorkspaceId | null
) => {
  if (source.kind === "url") {
    return source.url;
  }
  return workspaceId === null
    ? null
    : fileUrl(workspaceId, ExternalId.make(source.fileId), "full");
};

export function ImageBlock({ block }: BlockProps<"image">) {
  const { withFiles, workspaceId } = useChatDirectory();
  const [open, setOpen] = useState(false);
  const src = imageSrc(block.source, withFiles ? workspaceId : null);
  return (
    <div className="flex flex-col gap-1">
      {block.title === null ? null : (
        <span className="text-ink-muted text-xs">{block.title}</span>
      )}
      {src === null ? null : (
        <>
          <BlockImage
            alt={block.alt}
            onOpen={() => setOpen(true)}
            size={block.size}
            src={src}
          />
          <BlockImageLightbox
            alt={block.alt}
            onClose={() => setOpen(false)}
            open={open}
            size={block.size}
            src={src}
            title={block.title ?? (block.alt || "Image")}
          />
        </>
      )}
    </div>
  );
}
