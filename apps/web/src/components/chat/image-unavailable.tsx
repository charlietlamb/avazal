import { cn } from "@avazal/ui/lib/utils";
import { ImageBrokenIcon } from "@phosphor-icons/react";
import { MediaFailure } from "@/components/chat/media-failure";

const LABEL = "Image unavailable";

export function ImageUnavailable({
  className,
  compact = false,
  name,
  onRetry,
}: {
  readonly className?: string;
  readonly compact?: boolean;
  readonly name?: string;
  readonly onRetry?: () => void;
}) {
  if (compact) {
    return (
      <span
        aria-label={LABEL}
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
  return (
    <MediaFailure className={className} data-image-unavailable="">
      <MediaFailure.Icon icon={ImageBrokenIcon} />
      <MediaFailure.Title>{LABEL}</MediaFailure.Title>
      {name === undefined ? null : (
        <MediaFailure.Note>{name} couldn't be loaded.</MediaFailure.Note>
      )}
      {onRetry === undefined ? null : (
        <MediaFailure.Action onClick={onRetry}>Try again</MediaFailure.Action>
      )}
    </MediaFailure>
  );
}
