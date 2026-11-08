import { MediaScrub } from "@avazal/ui/components/media/media-scrub";
import { useAudioPlayer } from "@avazal/ui/lib/media/audio-player-context";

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
