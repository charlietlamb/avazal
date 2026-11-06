import { useAudioMedia } from "@avazal/ui/lib/audio-player-context";
import { mediaClock } from "@avazal/ui/lib/media-time";

export function AudioPlayerTime() {
  const second = useAudioMedia((media) => Math.floor(media.currentTime));
  return (
    <span
      className="min-w-8 shrink-0 text-right text-ink-subtle text-xs tabular-nums"
      data-audio-time=""
    >
      {mediaClock(second)}
    </span>
  );
}
