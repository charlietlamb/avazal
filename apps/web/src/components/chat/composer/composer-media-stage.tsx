import { Suspense } from "react";
import type { ComposerMediaItem } from "@/chat/composer/composer-media";
import { ComposerVideoPlayer } from "@/components/chat/video/lazy-video-players";
import { useBlobUrl } from "@/lib/use-blob-url";

export function ComposerMediaStage({
  item,
}: {
  readonly item: ComposerMediaItem;
}) {
  const { attachment, kind } = item;
  const url = useBlobUrl(attachment.file);
  if (url === null) {
    return null;
  }
  if (kind === "video") {
    return (
      <Suspense fallback={null}>
        <ComposerVideoPlayer label={attachment.name} src={url} />
      </Suspense>
    );
  }
  return (
    <div className="flex size-full items-center justify-center">
      {/* biome-ignore lint/correctness/useImageSize: a local file has no stored size, and the stage centres it so nothing around it moves. */}
      <img
        alt={attachment.name}
        className="max-h-full max-w-full rounded-sm object-contain"
        data-lightbox-media=""
        src={url}
      />
    </div>
  );
}
