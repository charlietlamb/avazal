import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { useState } from "react";
import { isImageFile, isVideoFile } from "@/chat/file-kinds";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ImageGrid } from "@/components/chat/image-grid";
import { LightboxItem } from "@/components/chat/video/lightbox-item";
import { MediaLightbox } from "@/components/chat/video/media-lightbox";
import { VideoAttachment } from "@/components/chat/video-attachment";

const isLiveVideo = (file: ChatFile) =>
  isVideoFile(file) && file.deletedAt === null;

const isMedia = (file: ChatFile) => isImageFile(file) || isLiveVideo(file);

export const isMediaFile = (file: ChatFile) =>
  isImageFile(file) || isVideoFile(file);

function SingleMedia({
  file,
  message,
}: {
  readonly file: ChatFile;
  readonly message: ChatMessage;
}) {
  return isVideoFile(file) ? (
    <VideoAttachment file={file} message={message} />
  ) : (
    <ImageAttachment file={file} />
  );
}

function MediaGrid({
  files,
  message,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
}) {
  const [open, setOpen] = useState<number | null>(null);
  if (!files.some(isVideoFile)) {
    return <ImageGrid files={files} />;
  }
  const current = open === null ? undefined : files[open];
  return (
    <>
      <ImageGrid files={files} onOpen={setOpen} />
      <MediaLightbox
        files={files}
        index={open ?? 0}
        message={message}
        onClose={() => setOpen(null)}
        onIndex={setOpen}
        open={open !== null}
      >
        {current === undefined ? null : <LightboxItem file={current} />}
      </MediaLightbox>
    </>
  );
}

export function MessageMedia({ message }: { readonly message: ChatMessage }) {
  const media = message.files.filter(isMedia);
  const tombstones = message.files.filter(
    (file) => isVideoFile(file) && file.deletedAt !== null
  );
  const [only] = media;
  return (
    <>
      {media.length === 1 && only !== undefined ? (
        <SingleMedia file={only} message={message} />
      ) : null}
      {media.length > 1 ? <MediaGrid files={media} message={message} /> : null}
      {tombstones.map((file) => (
        <VideoAttachment file={file} key={file.id} message={message} />
      ))}
    </>
  );
}
