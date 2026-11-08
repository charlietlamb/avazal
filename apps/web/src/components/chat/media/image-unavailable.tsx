import { ImageBrokenIcon } from "@phosphor-icons/react";
import { MediaFailure } from "@/components/chat/media-failure/media-failure";

export const IMAGE_UNAVAILABLE = "Image unavailable";

export function ImageUnavailable({
  className,
  name,
  onRetry,
}: {
  readonly className?: string;
  readonly name?: string;
  readonly onRetry?: () => void;
}) {
  return (
    <MediaFailure className={className} data-image-unavailable="">
      <MediaFailure.Icon icon={ImageBrokenIcon} />
      <MediaFailure.Title>{IMAGE_UNAVAILABLE}</MediaFailure.Title>
      {name === undefined ? null : (
        <MediaFailure.Note>{name} couldn't be loaded.</MediaFailure.Note>
      )}
      {onRetry === undefined ? null : (
        <MediaFailure.Action onClick={onRetry}>Try again</MediaFailure.Action>
      )}
    </MediaFailure>
  );
}
