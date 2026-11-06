import { formatSize } from "@avazal/schema/attachment";
import type { ChatFile } from "@avazal/schema/chat-message";
import { AudioPlayer } from "@avazal/ui/components/audio-player";
import { useAudioMedia } from "@avazal/ui/lib/audio-player-context";
import { mediaClock } from "@avazal/ui/lib/media-time";

const MS_PER_SECOND = 1000;

const knownSeconds = (file: ChatFile) =>
  file.durationMs === null || file.durationMs === undefined
    ? null
    : file.durationMs / MS_PER_SECOND;

export function AudioMeta({ file }: { readonly file: ChatFile }) {
  const failed = useAudioMedia((media) => media.errorCode !== null);
  const loaded = useAudioMedia((media) => media.duration);
  const seconds = loaded > 0 ? loaded : knownSeconds(file);
  const parts = [
    seconds === null ? null : mediaClock(Math.round(seconds)),
    file.size === null ? null : formatSize(file.size),
  ].filter((part) => part !== null);
  return (
    <AudioPlayer.Meta>
      {failed ? "Couldn't play this file" : parts.join(" · ")}
    </AudioPlayer.Meta>
  );
}
