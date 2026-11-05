import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { useMediaLoading } from "@/components/chat/media-loading";
import { useImageLoad } from "@/components/chat/use-image-load";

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
    <span className={cn(MEDIA_FRAME, "block h-40 w-full rounded-md bg-raised")}>
      {load.phase === "failed" ? (
        <ImageUnavailable onRetry={load.retry} />
      ) : (
        <img
          alt={alt}
          className="size-full object-contain"
          height={160}
          key={load.imageKey}
          loading={loading}
          width={640}
          {...load.image}
        />
      )}
    </span>
  );
}
