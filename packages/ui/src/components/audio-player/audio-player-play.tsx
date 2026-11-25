import { RingSpinner } from "@avazal/ui/components/feedback/ring-spinner";
import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import {
  useAudioMedia,
  useAudioPlayer,
} from "@avazal/ui/lib/media/audio-player-context";
import { cn } from "@avazal/ui/lib/utils";
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";

const BUFFERING_AFTER_MS = 300;

export function AudioPlayerPlay() {
  const { actions, meta } = useAudioPlayer();
  const paused = useAudioMedia((media) => media.paused);
  const waiting = useAudioMedia((media) => media.waiting);
  const failed = useAudioMedia((media) => media.errorCode !== null);
  const buffering = useDelayedFlag(waiting, BUFFERING_AFTER_MS);
  const Glyph = paused ? PlayIcon : PauseIcon;
  return (
    <button
      aria-label={`${paused ? "Play" : "Pause"} ${meta.label}`}
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full bg-ink text-panel outline-none transition-[opacity,scale] duration-exit hover:opacity-90 active:scale-96 disabled:pointer-events-none disabled:opacity-30 motion-reduce:transition-none",
        FOCUS_RING
      )}
      data-audio-play=""
      data-buffering={buffering ? "" : undefined}
      disabled={failed}
      onClick={actions.toggle}
      type="button"
    >
      {buffering ? (
        <RingSpinner size={12} strokeWidth={2} />
      ) : (
        <Glyph
          className={cn("size-3", paused && "translate-x-px")}
          weight="fill"
        />
      )}
    </button>
  );
}
