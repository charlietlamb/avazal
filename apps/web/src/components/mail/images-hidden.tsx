import { ImageIcon } from "@phosphor-icons/react";

export function ImagesHidden({
  count,
  onShow,
}: {
  readonly count: number;
  readonly onShow: () => void;
}) {
  return (
    <p className="flex items-center gap-1.5 text-ink-faint text-xs leading-4">
      <ImageIcon className="size-3.5 shrink-0 text-icon" />
      <span>
        {count === 1
          ? "1 remote image hidden"
          : `${count} remote images hidden`}
      </span>
      <span aria-hidden="true">·</span>
      <button
        className="cursor-pointer text-ink-muted underline-offset-2 hover:text-ink hover:underline"
        onClick={onShow}
        type="button"
      >
        Show images
      </button>
    </p>
  );
}
