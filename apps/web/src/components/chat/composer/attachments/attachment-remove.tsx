import { XIcon } from "@phosphor-icons/react";

export function AttachmentRemove({
  name,
  onRemove,
}: {
  readonly name: string;
  readonly onRemove: () => void;
}) {
  return (
    <button
      aria-label={`Remove ${name}`}
      className="absolute top-0 right-0 z-20 flex size-6 items-start justify-end p-0.75 opacity-0 outline-none transition-opacity focus-visible:opacity-100 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100"
      onClick={onRemove}
      onMouseDown={(event) => event.preventDefault()}
      type="button"
    >
      <span className="flex size-4.5 items-center justify-center rounded-full bg-media-scrim text-media-ink">
        <XIcon className="size-2.5" weight="bold" />
      </span>
    </button>
  );
}
