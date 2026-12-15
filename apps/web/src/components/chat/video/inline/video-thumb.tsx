import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import { ImagePreview } from "@/components/chat/media/image-preview";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { PlayBadge } from "@/components/chat/media/play-badge";
import { useImageLoad } from "@/components/chat/media/use-image-load";
import { VideoDurationPill } from "@/components/chat/video/controls/video-duration-pill";

const UNSIZED = { width: 480, height: 270 };

export function VideoThumb({
  showBadge = true,
  fit,
  file,
  thumb,
}: {
  readonly showBadge?: boolean;
  readonly fit: "cover" | "contain";
  readonly file: ChatFile;
  readonly thumb: string | null;
}) {
  const load = useImageLoad(thumb === null ? [] : [thumb]);
  const loading = useMediaLoading();
  const size = file.imageSize ?? UNSIZED;
  const pending = thumb !== null && load.phase === "loading";
  return (
    <span
      className={cn("absolute inset-0", pending ? "bg-panel" : null)}
      data-video-thumb={load.phase}
    >
      {pending ? (
        <ImagePreview
          fallback={<span className="absolute inset-0 bg-alpha-4" />}
          file={file}
          fit={fit}
        />
      ) : null}
      {thumb === null || load.phase === "failed" ? null : (
        <img
          alt=""
          className={cn(
            "size-full",
            fit === "cover" ? "object-cover" : "object-contain",
            pending ? "opacity-0" : null
          )}
          decoding="async"
          height={size.height}
          key={load.imageKey}
          loading={loading}
          width={size.width}
          {...load.image}
        />
      )}
      {pending || !showBadge ? null : (
        <>
          <PlayBadge />
          <VideoDurationPill durationMs={file.durationMs} />
        </>
      )}
    </span>
  );
}
