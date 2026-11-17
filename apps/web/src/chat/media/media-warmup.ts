import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { ChatFile } from "@avazal/schema/chat/messages/message";
import {
  inlineImageVariant,
  isImageFile,
  isVideoFile,
} from "@/chat/media/file-kinds";
import { fileUrl } from "@/chat/media/file-urls";

export const MEDIA_WARM_LIMIT = 8;

const warmed = new Set<string>();
const inFlight = new Set<HTMLImageElement>();

const shownAsMedia = (file: ChatFile) =>
  file.deletedAt === null && (isImageFile(file) || isVideoFile(file));

type MediaPage = Pick<MessagePage, "messages">;

export const mediaWorthWarming = (
  page: MediaPage,
  limit = MEDIA_WARM_LIMIT
): readonly ChatFile[] =>
  page.messages
    .flatMap((message) => message.files.filter(shownAsMedia))
    .slice(-limit)
    .toReversed();

export const warmImage = (source: string) => {
  if (typeof Image === "undefined" || warmed.has(source)) {
    return;
  }
  warmed.add(source);
  const image = new Image();
  image.fetchPriority = "low";
  image.decoding = "async";
  const settle = () => inFlight.delete(image);
  image.onload = settle;
  image.onerror = () => {
    settle();
    warmed.delete(source);
  };
  inFlight.add(image);
  image.src = source;
};

/* Loads the images and video posters a conversation opens on into the browser cache, newest first, so they paint with the messages. */
export const warmMedia = (
  workspaceId: ChatWorkspaceId,
  page: MediaPage,
  limit = MEDIA_WARM_LIMIT
) => {
  for (const file of mediaWorthWarming(page, limit)) {
    warmImage(
      fileUrl(
        workspaceId,
        file.id,
        isVideoFile(file) ? "thumb" : inlineImageVariant(file)
      )
    );
  }
};
