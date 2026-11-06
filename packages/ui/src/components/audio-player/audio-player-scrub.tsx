import { MediaScrub } from "@avazal/ui/components/media-scrub";
import { useAudioPlayer } from "@avazal/ui/lib/audio-player-context";

export function AudioPlayerScrub() {
  const { actions, meta } = useAudioPlayer();
  return (
    <MediaScrub
      actions={actions}
      className="mr-1.5 flex-1"
      data-audio-scrub=""
      look="audio"
      store={meta.store}
    />
  );
}
