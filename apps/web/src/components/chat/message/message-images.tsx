import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { type ReactNode, useState } from "react";
import { isImageFile } from "@/chat/media/file-kinds";
import { warmImage } from "@/chat/media/media-warmup";
import { galleryImages } from "@/components/chat/blocks/media/block-image-gallery";
import { BlockImageLightbox } from "@/components/chat/blocks/media/block-image-lightbox";
import type { messageAttachmentRuns } from "@/components/chat/files/message-attachments";
import {
  type MessageImage,
  MessageImageGallery,
} from "@/components/chat/message/message-image-gallery";
import { isPreviewableMedia } from "@/components/chat/message/message-media";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { useFileHref } from "@/components/chat/surfaces/file-image";

export function MessageImages({
  children,
  files,
  message,
  runs,
}: {
  readonly children: ReactNode;
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
  readonly runs: ReturnType<typeof messageAttachmentRuns>;
}) {
  const directory = useChatDirectory();
  const fileHref = useFileHref();
  const [preview, setPreview] = useState({ index: 0, open: false });
  const appImages = runs.flatMap((run) =>
    run._tag === "AppBlocks" ? galleryImages(run.blocks, directory) : []
  );
  const uploads = files.some(isImageFile)
    ? files.filter(isPreviewableMedia)
    : [];
  const images = [...uploads, ...appImages];
  const select = (index: number) => {
    for (const neighbour of [images[index - 1], images[index + 1]]) {
      if (
        neighbour !== undefined &&
        !("block" in neighbour) &&
        isImageFile(neighbour)
      ) {
        const href = fileHref(neighbour, "full");
        if (href !== null) {
          warmImage(href);
        }
      }
    }
    setPreview({ index, open: true });
  };
  const open = (image: MessageImage) => {
    const index = images.indexOf(image);
    if (index < 0) {
      return false;
    }
    select(index);
    return true;
  };
  return (
    <MessageImageGallery
      value={
        appImages.length === 0
          ? null
          : { actions: { open }, state: { appImages } }
      }
    >
      {children}
      {appImages.length === 0 ? null : (
        <BlockImageLightbox
          images={images}
          index={preview.index}
          message={message}
          onClose={() => setPreview((current) => ({ ...current, open: false }))}
          onSelect={select}
          open={preview.open}
        />
      )}
    </MessageImageGallery>
  );
}
