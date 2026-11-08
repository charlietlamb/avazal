import { cn } from "@avazal/ui/lib/utils";
import { ImageBrokenIcon } from "@phosphor-icons/react";
import { IMAGE_UNAVAILABLE } from "@/components/chat/media/image-unavailable";

export function ImageUnavailableTile({
  className,
}: {
  readonly className?: string;
}) {
  return (
    <span
      aria-label={IMAGE_UNAVAILABLE}
      className={cn(
        "flex size-full items-center justify-center bg-fill-card text-icon",
        className
      )}
      data-image-unavailable=""
      role="img"
    >
      <ImageBrokenIcon className="size-4" />
    </span>
  );
}
