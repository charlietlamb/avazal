import type { ComposerMediaItem } from "@/chat/composer/composer-media";
import { useBlobUrl } from "@/lib/use-blob-url";

export function ComposerMediaThumb({
  item,
}: {
  readonly item: ComposerMediaItem;
}) {
  const url = useBlobUrl(item.attachment.file);
  if (url === null) {
    return null;
  }
  if (item.kind === "image") {
    return (
      <img
        alt=""
        className="pointer-events-none size-full object-cover"
        decoding="async"
        height={64}
        src={url}
        width={64}
      />
    );
  }
  /* The fragment seeks past a black first frame so the tile shows a real still. */
  return (
    <video
      aria-hidden
      className="pointer-events-none size-full object-cover"
      muted
      playsInline
      preload="metadata"
      src={`${url}#t=0.1`}
      tabIndex={-1}
    />
  );
}
