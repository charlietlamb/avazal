import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { isImageFile } from "@/chat/media/file-kinds";
import { warmImage } from "@/chat/media/media-warmup";
import { useOpenMedia } from "@/chat/media/open-media";
import { ImageAttachment } from "@/components/chat/media/image-attachment";
import { ImageGrid } from "@/components/chat/media/image-grid";
import { useMessageTarget } from "@/components/chat/message/message-context";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { LightboxItem } from "@/components/chat/video/stage/lightbox-item";
import { MediaLightbox } from "@/components/chat/video/stage/media-lightbox";

export function MediaGallery({
  files,
  message,
  openInMessage,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
  readonly openInMessage?: (file: ChatFile) => boolean;
}) {
  const place = useMessageTarget()?.place ?? null;
  const media = useOpenMedia(place, files);
  const fileHref = useFileHref();
  const [only, ...rest] = files;
  const current = media.index === null ? undefined : files[media.index];
  const open = (index: number) => {
    const file = files[index];
    if (file === undefined || !openInMessage?.(file)) {
      show(index);
    }
  };
  const show = (index: number) => {
    for (const neighbour of [files[index - 1], files[index + 1]]) {
      const href =
        neighbour !== undefined && isImageFile(neighbour)
          ? fileHref(neighbour, "full")
          : null;
      if (href !== null) {
        warmImage(href);
      }
    }
    media.open(index);
  };
  return (
    <>
      {only !== undefined && rest.length === 0 ? (
        <ImageAttachment file={only} onOpen={() => open(0)} />
      ) : (
        <ImageGrid files={files} onOpen={open} />
      )}
      <MediaLightbox
        files={files}
        index={media.index ?? 0}
        message={message}
        onClose={media.close}
        onIndex={show}
        open={media.index !== null}
      >
        {current === undefined ? null : <LightboxItem file={current} />}
      </MediaLightbox>
    </>
  );
}
