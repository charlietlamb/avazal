import { GlowDither } from "@avazal/ui/components/ui/dither/glow-dither";
import { ImageDither } from "@avazal/ui/components/ui/dither/image-dither";
import type { NewTabBackground } from "@/components/new-tab/background/new-tab-background";

export function NewTabBackdrop({
  background,
}: {
  readonly background: NewTabBackground | null;
}) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      data-design="new-tab-backdrop"
    >
      {background === null ? (
        <>
          <GlowDither className="absolute inset-0" />
          <div className="absolute inset-0 bg-linear-to-b from-30% from-panel/0 via-55% via-panel/80 to-75% to-panel dark:via-65% dark:via-panel/70 dark:to-90%" />
        </>
      ) : (
        <>
          <ImageDither
            className="absolute inset-0"
            moving={background.moving}
            src={background.src}
          />
          <div
            className="absolute inset-0 bg-media-scrim/20"
            data-design="new-tab-dim"
          />
        </>
      )}
    </div>
  );
}
