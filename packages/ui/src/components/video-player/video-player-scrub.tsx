import { useMediaFill } from "@avazal/ui/hooks/use-media-fill";
import { mediaClock, spokenDuration } from "@avazal/ui/lib/media-time";
import { cn } from "@avazal/ui/lib/utils";
import { useMedia, useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

const STEP = 5;
const GLIDE =
  "transition-[scale,translate] duration-250 ease-linear group-data-active/scrub:transition-none motion-reduce:transition-none";
const LARGE_STEP = 10;

const fractionAt = (event: PointerEvent<HTMLElement>) => {
  const rect = event.currentTarget.getBoundingClientRect();
  return rect.width > 0
    ? Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    : 0;
};

export function VideoPlayerScrub() {
  const { actions, meta } = useVideoPlayer();
  const track = useRef<HTMLDivElement | null>(null);
  const [pointer, setPointer] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const second = useMedia((media) => Math.floor(media.currentTime));
  const duration = useMedia((media) => media.duration);
  useMediaFill(meta.store, track, dragging || pointer !== null);
  const seekAt = (event: PointerEvent<HTMLElement>) =>
    actions.seekTo(fractionAt(event) * duration);
  const keys: Readonly<Record<string, () => void>> = {
    Home: () => actions.seekTo(0),
    End: () => actions.seekTo(duration),
    PageUp: () => actions.seekBy(LARGE_STEP),
    PageDown: () => actions.seekBy(-LARGE_STEP),
    ArrowRight: () => actions.seekBy(STEP),
    ArrowUp: () => actions.seekBy(STEP),
    ArrowLeft: () => actions.seekBy(-STEP),
    ArrowDown: () => actions.seekBy(-STEP),
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const run = keys[event.key];
    if (run !== undefined) {
      event.preventDefault();
      run();
    }
  };
  const active = dragging || pointer !== null;
  return (
    <div
      aria-label="Seek"
      aria-valuemax={Math.floor(duration)}
      aria-valuemin={0}
      aria-valuenow={second}
      aria-valuetext={`${spokenDuration(second)} of ${spokenDuration(duration)}`}
      className="group/scrub relative flex h-4 cursor-pointer touch-none items-center outline-none"
      data-active={active ? "" : undefined}
      data-video-scrub=""
      onKeyDown={onKeyDown}
      onLostPointerCapture={() => setDragging(false)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
        seekAt(event);
      }}
      onPointerLeave={() => setPointer(null)}
      onPointerMove={(event) => {
        setPointer(fractionAt(event));
        if (dragging) {
          seekAt(event);
        }
      }}
      ref={track}
      role="slider"
      tabIndex={0}
    >
      <span className="relative h-0.75 w-full overflow-hidden rounded-2xs bg-media-ink/25 transition-[height] duration-100 contain-layout contain-paint group-focus-visible/scrub:h-1.25 group-data-active/scrub:h-1.25 motion-reduce:transition-none">
        <span className="absolute inset-0 origin-left scale-x-(--buffer) bg-media-ink/35" />
        <span
          className={cn(
            "absolute inset-0 origin-left scale-x-(--fill) bg-media-ink",
            GLIDE
          )}
        />
      </span>
      <span
        className={cn(
          "pointer-events-none absolute inset-0 flex translate-x-[calc(var(--fill)*100%)] items-center",
          GLIDE
        )}
      >
        <span
          className={cn(
            "size-3 -translate-x-1/2 rounded-full bg-media-ink opacity-0",
            "group-focus-visible/scrub:opacity-100 group-focus-visible/scrub:ring-2 group-focus-visible/scrub:ring-media-ink/70 group-data-active/scrub:opacity-100"
          )}
        />
      </span>
      {pointer === null ? null : (
        <span
          className="pointer-events-none absolute bottom-full mb-2 flex min-h-7 -translate-x-1/2 items-center rounded-md bg-raised px-2.5 font-medium text-ink text-xs tabular-nums shadow-tooltip"
          data-video-seek-tooltip=""
          style={{
            left: `clamp(1.5rem, ${pointer * 100}%, calc(100% - 1.5rem))`,
          }}
        >
          {mediaClock(pointer * duration)}
        </span>
      )}
    </div>
  );
}
