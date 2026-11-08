import { MediaScrub } from "@avazal/ui/components/media/media-scrub";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";

export function VideoPlayerScrub() {
  const { actions, meta } = useVideoPlayer();
  return (
    <MediaScrub
      actions={actions}
      data-video-scrub=""
      look="video"
      store={meta.store}
    />
  );
}
