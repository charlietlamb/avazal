import { MediaScrub } from "@avazal/ui/components/media-scrub";
import { useAudioPlayer } from "@avazal/ui/lib/audio-player-context";

export function AudioPlayerScrub() {
  const { actions, meta } = useAudioPlayer();
  return (
    <MediaScrub
      actions={actions}
      className="h-3"
      data-audio-scrub=""
      look="audio"
      store={meta.store}
    />
  );
}
