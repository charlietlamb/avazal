import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { isImageFile } from "@/chat/media/file-kinds";

const SHOWN_IMAGES = 2;

export const messageMedia = (files: readonly ChatFile[]) => {
  const live = files.filter((file) => file.deletedAt === null);
  const images = live.filter(isImageFile).slice(0, SHOWN_IMAGES);
  const file = images.length === 0 ? (live[0] ?? null) : null;
  return {
    images,
    file,
    more: live.length - images.length - (file === null ? 0 : 1),
  };
};
