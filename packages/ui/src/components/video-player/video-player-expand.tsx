import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { MEDIA_GLYPH } from "@avazal/ui/lib/media/video-player-styles";
import { CornersOutIcon } from "@phosphor-icons/react";

export function VideoPlayerExpand() {
  const { actions } = useVideoPlayer();
  return (
    <VideoPlayerButton
      data-video-expand=""
      hint="F"
      label="Expand"
      onClick={actions.expand}
    >
      <CornersOutIcon className={MEDIA_GLYPH} weight="bold" />
    </VideoPlayerButton>
  );
}
