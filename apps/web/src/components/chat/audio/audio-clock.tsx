import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { AudioPlayer } from "@avazal/ui/components/audio-player/audio-player";
import { useAudioMedia } from "@avazal/ui/lib/media/audio-player-context";
import { mediaClock } from "@avazal/ui/lib/media/media-time";

const MS_PER_SECOND = 1000;

const knownSeconds = (file: ChatFile) =>
  file.durationMs === null || file.durationMs === undefined
    ? null
    : file.durationMs / MS_PER_SECOND;

const clockText = (current: number, total: number | null, started: boolean) => {
  if (total === null) {
    return started ? mediaClock(current) : "";
  }
  const length = mediaClock(Math.round(total));
  return started ? `${mediaClock(current)} / ${length}` : length;
};

export function AudioClock({ file }: { readonly file: ChatFile }) {
  const failed = useAudioMedia((media) => media.errorCode !== null);
  const loaded = useAudioMedia((media) => media.duration);
  const current = useAudioMedia((media) => Math.floor(media.currentTime));
  const started = useAudioMedia(
    (media) => !media.paused || media.currentTime > 0
  );
  const total = loaded > 0 ? loaded : knownSeconds(file);
  return (
    <AudioPlayer.Time>
      {failed ? "Unavailable" : clockText(current, total, started)}
    </AudioPlayer.Time>
  );
}
