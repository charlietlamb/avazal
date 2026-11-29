import { FileXIcon } from "@phosphor-icons/react";
import { MediaFailure } from "@/components/chat/media-failure/media-failure";

export function ArtifactUnavailable({
  onRetry,
}: {
  readonly onRetry: () => void;
}) {
  return (
    <MediaFailure data-artifact-unavailable="">
      <MediaFailure.Icon icon={FileXIcon} />
      <MediaFailure.Title>Couldn't load this</MediaFailure.Title>
      <MediaFailure.Action onClick={onRetry}>Try again</MediaFailure.Action>
    </MediaFailure>
  );
}
