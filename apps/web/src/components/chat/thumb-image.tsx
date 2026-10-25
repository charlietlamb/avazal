import { cn } from "@avazal/ui/lib/utils";
import { ImageUnavailable } from "@/components/chat/image-unavailable";
import { useImageLoad } from "@/components/chat/use-image-load";

const THUMB = "size-16 shrink-0 rounded-sm ring-1 ring-border";

export function ThumbImage({
  alt = "",
  className = THUMB,
  size = 64,
  src,
}: {
  readonly alt?: string;
  readonly className?: string;
  readonly size?: number;
  readonly src: string;
}) {
  const load = useImageLoad([src]);
  if (load.phase === "failed") {
    return <ImageUnavailable className={className} compact />;
  }
  return (
    <img
      alt={alt}
      className={cn(className, "object-cover")}
      height={size}
      key={load.imageKey}
      loading="lazy"
      width={size}
      {...load.image}
    />
  );
}
