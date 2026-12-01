import { ArrowCounterClockwiseIcon, PushPinIcon } from "@phosphor-icons/react";

export function PinnedNote({ onUnpin }: { readonly onUnpin: () => void }) {
  return (
    <div
      className="flex flex-col border-divider border-t"
      data-design="pinned-note"
    >
      <p className="flex flex-col gap-1 px-3 pt-2.5 pb-2">
        <span className="flex items-center gap-1.5 font-medium text-ink text-label leading-4">
          <PushPinIcon className="size-3.5 text-icon" />
          Set by you
        </span>
        <span className="text-ink-muted text-xs leading-4">
          Editing the words won’t change this chip. The others still follow what
          you type.
        </span>
      </p>
      <button
        className="mx-1 mb-1 flex h-7 items-center gap-2 rounded-row px-2 text-ink-secondary text-label outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
        onClick={onUnpin}
        type="button"
      >
        <ArrowCounterClockwiseIcon className="size-3.5 text-icon" />
        Let the words decide
      </button>
    </div>
  );
}
