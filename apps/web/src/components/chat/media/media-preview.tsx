import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { PlayBadge } from "@/components/chat/media/play-badge";
import { useImageLoad } from "@/components/chat/media/use-image-load";

const PREVIEW_WIDTH = 456;
const PREVIEW_HEIGHT = 228;

export function MediaPreview({
  alt,
  className,
  play,
  url,
}: {
  readonly alt: string;
  readonly className: string;
  readonly play: boolean;
  readonly url: string;
}) {
  const load = useImageLoad([url]);
  const loading = useMediaLoading();
  return (
    <span
      className={cn(MEDIA_FRAME, "block w-full shrink-0 bg-raised", className)}
    >
      {load.phase === "failed" ? (
        <ImageUnavailable />
      ) : (
        <img
          alt={alt}
          className="size-full object-cover"
          height={PREVIEW_HEIGHT}
          key={load.imageKey}
          loading={loading}
          width={PREVIEW_WIDTH}
          {...load.image}
        />
      )}
      {play && load.phase !== "failed" ? <PlayBadge /> : null}
    </span>
  );
}
