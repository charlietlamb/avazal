import { ExternalId } from "@avazal/schema/chat/ids";
import { createContext } from "react";
import type { AppBlock } from "@/chat/app-content/app-content";
import { fileUrl } from "@/chat/media/file-urls";
import type { useChatDirectory } from "@/components/chat/shell/chat-context";

type Image = Extract<AppBlock, { kind: "image" }>;
type Directory = Pick<
  ReturnType<typeof useChatDirectory>,
  "withFiles" | "workspaceId"
>;

export interface GalleryImage {
  readonly block: Image;
  readonly src: string;
}

export const BlockImageGallery = createContext<readonly GalleryImage[]>([]);

export const galleryImage = (
  block: Image,
  { withFiles, workspaceId }: Directory
): GalleryImage | null => {
  if (block.source.kind === "url") {
    return { block, src: block.source.url };
  }
  return withFiles && workspaceId !== null
    ? {
        block,
        src: fileUrl(workspaceId, ExternalId.make(block.source.fileId), "full"),
      }
    : null;
};

export const galleryImages = (
  blocks: readonly AppBlock[],
  directory: Directory
): readonly GalleryImage[] =>
  blocks.flatMap((block) => {
    if (block.kind === "container") {
      return galleryImages(block.blocks, directory);
    }
    const image =
      block.kind === "image" ? galleryImage(block, directory) : null;
    return image === null ? [] : [image];
  });
