import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { useMediaLoading } from "@/components/chat/media-loading";
import { PlayBadge } from "@/components/chat/play-badge";
import { useImageLoad } from "@/components/chat/use-image-load";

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
