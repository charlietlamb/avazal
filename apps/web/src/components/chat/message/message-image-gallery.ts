import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { createContext } from "react";
import type { GalleryImage } from "@/components/chat/blocks/media/block-image-gallery";

export type MessageImage = GalleryImage | ChatFile;

interface MessageImageScope {
  readonly actions: {
    readonly open: (image: MessageImage) => boolean;
  };
  readonly state: {
    readonly appImages: readonly GalleryImage[];
  };
}

export const MessageImageGallery = createContext<MessageImageScope | null>(
  null
);
