import { cn } from "@avazal/ui/lib/utils";
import type { AppImageSize } from "@/chat/app-content/app-content";
import { fitBox } from "@/chat/media/file-kinds";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import {
  MEDIA_FRAME,
  MEDIA_TILE_FOCUS,
} from "@/components/chat/media/media-frame";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { MediaOverlayButton } from "@/components/chat/media/media-overlay-button";
import { useImageLoad } from "@/components/chat/media/use-image-load";

const BOX = { width: 420, height: 260 } as const;

const unsizedFrame = (phase: "loading" | "loaded" | "failed") =>
  phase === "loaded" ? "w-fit" : "h-65 w-105";

export function BlockImage({
  alt,
  onOpen,
  size,
  src,
}: {
  readonly alt: string;
  readonly onOpen: () => void;
  readonly size: AppImageSize | undefined;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  const loading = useMediaLoading();
  const box = size === undefined ? undefined : fitBox(size, BOX);
  return (
    <span
      className={cn(
        MEDIA_FRAME,
        "block max-w-[min(100%,26.25rem)] rounded-md bg-raised",
        MEDIA_TILE_FOCUS,
        box === undefined ? unsizedFrame(load.phase) : null
      )}
      style={
        box === undefined
          ? undefined
          : { width: box.width, aspectRatio: `${box.width} / ${box.height}` }
      }
    >
      {load.phase === "failed" ? (
        <ImageUnavailable onRetry={load.retry} />
      ) : (
        <>
          <img
            alt={alt}
            className={cn(
              "block",
              box === undefined
                ? "h-auto max-h-65 w-auto max-w-full"
                : "size-full object-cover"
            )}
            height={box?.height ?? BOX.height}
            key={load.imageKey}
            loading={loading}
            width={box?.width ?? BOX.width}
            {...load.image}
          />
          <MediaOverlayButton
            aria-label={`Open ${alt}`}
            className="cursor-zoom-in"
            onClick={onOpen}
          />
        </>
      )}
    </span>
  );
}
