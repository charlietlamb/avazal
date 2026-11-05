import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { useState } from "react";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ImageGrid } from "@/components/chat/image-grid";
import { LightboxItem } from "@/components/chat/video/lightbox-item";
import { MediaLightbox } from "@/components/chat/video/media-lightbox";

export function MediaGallery({
  files,
  message,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [only, ...rest] = files;
  const current = open === null ? undefined : files[open];
  return (
    <>
      {only !== undefined && rest.length === 0 ? (
        <ImageAttachment file={only} onOpen={() => setOpen(0)} />
      ) : (
        <ImageGrid files={files} onOpen={setOpen} />
      )}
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
