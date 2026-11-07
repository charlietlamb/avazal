import { VideoPlayerSpinner } from "@avazal/ui/components/video-player/video-player-spinner";
import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import {
  useMedia,
  useVideoPlayer,
} from "@avazal/ui/lib/media/video-player-context";
import { MEDIA_FOCUS } from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import { PlayIcon } from "@phosphor-icons/react";

const BUFFERING_AFTER_MS = 300;

export function VideoPlayerSurface() {
  const { actions, meta } = useVideoPlayer();
  const paused = useMedia((media) => media.paused);
  const waiting = useMedia((media) => media.waiting);
  const buffering = useDelayedFlag(waiting, BUFFERING_AFTER_MS);
  return (
    <button
      aria-label={`${paused ? "Play" : "Pause"} ${meta.label}`}
      className={cn(
        "absolute inset-0 flex items-center justify-center",
        MEDIA_FOCUS
      )}
      data-video-surface=""
      onClick={actions.toggle}
      onDoubleClick={actions.expand}
      type="button"
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full bg-media-scrim text-media-ink ring-1 ring-edge ring-inset",
          paused || waiting ? null : "invisible"
        )}
        data-buffering={buffering ? "" : undefined}
        data-video-badge=""
      >
        {buffering ? (
          <VideoPlayerSpinner />
        ) : (
          <PlayIcon className="size-4.5 translate-x-px" weight="fill" />
        )}
      </span>
    </button>
  );
}
