import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import {
  useMedia,
  useVideoPlayer,
} from "@avazal/ui/lib/media/video-player-context";
import {
  MEDIA_FOCUS,
  MEDIA_GLYPH,
} from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import { SpeakerHighIcon, SpeakerSlashIcon } from "@phosphor-icons/react";
import type { KeyboardEvent, PointerEvent } from "react";

const STEP = 0.1;

const levelAt = (event: PointerEvent<HTMLElement>) => {
  const rect = event.currentTarget.getBoundingClientRect();
  return rect.height > 0
    ? Math.min(1, Math.max(0, (rect.bottom - event.clientY) / rect.height))
    : 0;
};

export function VideoPlayerVolume() {
  const { actions } = useVideoPlayer();
  const volume = useMedia((media) => media.volume);
  const muted = useMedia((media) => media.muted);
  const silent = muted || volume === 0;
  const level = silent ? 0 : volume;
  const Glyph = silent ? SpeakerSlashIcon : SpeakerHighIcon;
  const keys: Readonly<Record<string, () => void>> = {
    ArrowUp: () => actions.setVolume(level + STEP),
    ArrowRight: () => actions.setVolume(level + STEP),
    ArrowDown: () => actions.setVolume(level - STEP),
    ArrowLeft: () => actions.setVolume(level - STEP),
    Home: () => actions.setVolume(0),
    End: () => actions.setVolume(1),
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const run = keys[event.key];
    if (run !== undefined) {
      event.preventDefault();
      run();
    }
  };
  return (
    <div className="group/volume relative flex" data-video-volume="">
      <div
        className={cn(
          "pointer-events-none absolute bottom-full left-1/2 flex h-28 w-9 -translate-x-1/2 justify-center rounded-md bg-media-scrim py-3 opacity-0",
          "group-focus-within/volume:pointer-events-auto group-focus-within/volume:opacity-100 group-hover/volume:pointer-events-auto group-hover/volume:opacity-100",
          "@max-[320px]/player:hidden"
        )}
        data-video-volume-popover=""
      >
        <div
          aria-label="Volume"
          aria-orientation="vertical"
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={Math.round(level * 100)}
          aria-valuetext={
            silent ? "Muted" : `${Math.round(level * 100)} percent`
          }
          className={cn(
            "group/level relative flex w-4 cursor-pointer touch-none justify-center rounded-sm",
            MEDIA_FOCUS
          )}
          data-video-volume-slider=""
          onKeyDown={onKeyDown}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            actions.setVolume(levelAt(event));
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              actions.setVolume(levelAt(event));
            }
          }}
          role="slider"
          style={{ "--level": `${level * 100}%` } as Record<string, string>}
          tabIndex={0}
        >
          <span className="relative h-full w-1 overflow-hidden rounded-2xs bg-media-ink/25">
            <span className="absolute inset-x-0 bottom-0 h-(--level) bg-media-ink" />
          </span>
          <span className="pointer-events-none absolute bottom-(--level) size-3 translate-y-1/2 rounded-full bg-media-ink" />
        </div>
      </div>
      <VideoPlayerButton
        className="group-hover/volume:bg-media-ink/12"
        data-video-mute=""
        hint="M"
        label={silent ? "Unmute" : "Mute"}
        onClick={actions.toggleMuted}
      >
        <Glyph className={MEDIA_GLYPH} weight="fill" />
      </VideoPlayerButton>
    </div>
  );
}
