import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailableTile } from "@/components/chat/media/image-unavailable-tile";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { useImageLoad } from "@/components/chat/media/use-image-load";

export function ThumbImage({
  alt = "",
  className = "size-16 rounded-sm",
  size = 64,
  src,
}: {
  readonly alt?: string;
  readonly className?: string;
  readonly size?: number;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  return (
    <span className={cn(MEDIA_FRAME, "block shrink-0", className)}>
      {load.phase === "failed" ? (
        <ImageUnavailableTile />
      ) : (
        <img
          alt={alt}
          className="size-full object-cover"
          height={size}
          key={load.imageKey}
          loading="lazy"
          width={size}
          {...load.image}
        />
      )}
    </span>
  );
}
