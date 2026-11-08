import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import {
  useMedia,
  useVideoPlayer,
} from "@avazal/ui/lib/media/video-player-context";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { PauseIcon, PlayIcon } from "@phosphor-icons/react";

export function VideoPlayerPlay() {
  const { actions } = useVideoPlayer();
  const paused = useMedia((media) => media.paused);
  const Glyph = paused ? PlayIcon : PauseIcon;
  return (
    <VideoPlayerButton
      data-video-play=""
      hint="K"
      label={paused ? "Play" : "Pause"}
      onClick={actions.toggle}
    >
      <Glyph className={MEDIA_GLYPH} weight="fill" />
    </VideoPlayerButton>
  );
}
