import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import { useFullscreen } from "@avazal/ui/hooks/media/use-fullscreen";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { ArrowsInIcon, ArrowsOutIcon } from "@phosphor-icons/react";

export function VideoPlayerFullscreen() {
  const { actions, meta } = useVideoPlayer();
  const fullscreen = useFullscreen(meta.container);
  const Glyph = fullscreen ? ArrowsInIcon : ArrowsOutIcon;
  return (
    <VideoPlayerButton
      data-video-fullscreen=""
      hint="F"
      label={fullscreen ? "Exit full screen" : "Full screen"}
      onClick={actions.toggleFullscreen}
    >
      <Glyph className={MEDIA_GLYPH} weight="bold" />
    </VideoPlayerButton>
  );
}
