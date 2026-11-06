import { RingSpinner } from "@avazal/ui/components/ring-spinner";
import { useDelayedFlag } from "@avazal/ui/hooks/use-delayed-flag";
import {
  useAudioMedia,
  useAudioPlayer,
} from "@avazal/ui/lib/audio-player-context";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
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
        "flex size-9 shrink-0 items-center justify-center rounded-full bg-ink text-panel outline-none transition-[opacity,scale] duration-100 hover:opacity-90 active:scale-96 disabled:pointer-events-none disabled:opacity-30 motion-reduce:transition-none",
        FOCUS_RING
      )}
      data-audio-play=""
      data-buffering={buffering ? "" : undefined}
      disabled={failed}
      onClick={actions.toggle}
      type="button"
    >
      {buffering ? (
        <RingSpinner size={16} strokeWidth={2} />
      ) : (
        <Glyph
          className={cn("size-4", paused && "translate-x-px")}
          weight="fill"
        />
      )}
    </button>
  );
}
