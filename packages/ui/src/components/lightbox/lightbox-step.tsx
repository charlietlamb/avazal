import { MEDIA_FOCUS } from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";

const SIDE = {
  previous: { label: "Previous", Glyph: CaretLeftIcon, place: "left-3.5" },
  next: { label: "Next", Glyph: CaretRightIcon, place: "right-3.5" },
} as const;

export function LightboxStep({
  direction,
  onStep,
}: {
  readonly direction: keyof typeof SIDE;
  readonly onStep: (() => void) | null;
}) {
  if (onStep === null) {
    return null;
  }
  const { label, Glyph, place } = SIDE[direction];
  return (
    <button
      aria-label={label}
      className={cn(
        "absolute top-1/2 z-10 flex size-9 -translate-y-1/2 items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset",
        MEDIA_FOCUS,
        place
      )}
      data-lightbox-step={direction}
      onClick={onStep}
      type="button"
    >
      <Glyph className="size-4" weight="bold" />
    </button>
  );
}
