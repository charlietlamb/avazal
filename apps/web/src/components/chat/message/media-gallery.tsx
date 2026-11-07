import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { useOpenMedia } from "@/chat/open-media";
import { ImageAttachment } from "@/components/chat/image-attachment";
import { ImageGrid } from "@/components/chat/image-grid";
import { useMessageTarget } from "@/components/chat/message/message-context";
import { LightboxItem } from "@/components/chat/video/lightbox-item";
import { MediaLightbox } from "@/components/chat/video/media-lightbox";

export function MediaGallery({
  files,
  message,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
}) {
  const place = useMessageTarget()?.place ?? null;
  const media = useOpenMedia(place, files);
  const [only, ...rest] = files;
  const current = media.index === null ? undefined : files[media.index];
  return (
    <>
      {only !== undefined && rest.length === 0 ? (
        <ImageAttachment file={only} onOpen={() => media.open(0)} />
      ) : (
        <ImageGrid files={files} onOpen={media.open} />
      )}
      <MediaLightbox
        files={files}
        index={media.index ?? 0}
        message={message}
        onClose={media.close}
        onIndex={media.open}
        open={media.index !== null}
      >
        {current === undefined ? null : <LightboxItem file={current} />}
      </MediaLightbox>
    </>
  );
}
