import { PlayIcon } from "@phosphor-icons/react";

export function PlayBadge() {
  return (
    <span className="absolute inset-0 flex items-center justify-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset">
        <PlayIcon className="size-4.5 translate-x-px" weight="fill" />
      </span>
    </span>
  );
}
