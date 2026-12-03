import { formatSize } from "@avazal/schema/mail/content/attachment";
import { Lightbox } from "@avazal/ui/components/lightbox/lightbox";
import { useCallback } from "react";
import type { ComposerAttachment } from "@/chat/composer/editor/composer-state";

const STAGE_MEDIA =
  "h-auto max-h-full w-auto max-w-full rounded-md object-contain";

function LocalVideo({ source }: { readonly source: Blob }) {
  const show = useCallback(
    (video: HTMLVideoElement | null) => {
      if (video === null) {
        return;
      }
      const url = URL.createObjectURL(source);
      video.src = url;
      return () => {
        video.removeAttribute("src");
        video.load();
        URL.revokeObjectURL(url);
      };
    },
    [source]
  );
  return (
    <video className={STAGE_MEDIA} controls ref={show}>
      <track kind="captions" />
    </video>
  );
}

function StageMedia({
  attachment,
}: {
  readonly attachment: ComposerAttachment;
}) {
  const { preview, source } = attachment;
  if (preview._tag === "Video" && source !== null) {
    return <LocalVideo source={source} />;
  }
  return preview._tag === "Image" ? (
    <img
      alt={attachment.name}
      className={STAGE_MEDIA}
      height={preview.height}
      src={preview.url}
      width={preview.width}
    />
  ) : null;
}

export function AttachmentLightbox({
  attachment,
  onClose,
}: {
  readonly attachment: ComposerAttachment;
  readonly onClose: () => void;
}) {
  return (
    <Lightbox label={attachment.name} onClose={onClose}>
      <Lightbox.Header>
        <Lightbox.Title meta={formatSize(attachment.size)}>
          {attachment.name}
        </Lightbox.Title>
        <Lightbox.Close />
      </Lightbox.Header>
      <Lightbox.Stage onDismiss={onClose}>
        <StageMedia attachment={attachment} />
      </Lightbox.Stage>
    </Lightbox>
  );
}
