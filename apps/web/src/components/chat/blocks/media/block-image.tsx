import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailable } from "@/components/chat/media/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { useMediaLoading } from "@/components/chat/media/media-loading";
import { useImageLoad } from "@/components/chat/media/use-image-load";

const BOX = { width: 420, height: 260 } as const;

export function BlockImage({
  alt,
  src,
}: {
  readonly alt: string;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  const loading = useMediaLoading();
  return (
    <span
      className={cn(
        MEDIA_FRAME,
        "block h-65 max-w-[min(100%,26.25rem)] rounded-md bg-raised",
        load.phase === "loaded" ? "w-fit" : "w-105"
      )}
    >
      {load.phase === "failed" ? (
        <ImageUnavailable onRetry={load.retry} />
      ) : (
        <img
          alt={alt}
          className="block h-full w-auto max-w-full object-contain"
          height={BOX.height}
          key={load.imageKey}
          loading={loading}
          width={BOX.width}
          {...load.image}
        />
      )}
    </span>
  );
}
