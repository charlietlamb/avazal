import { MediaRateItems } from "@avazal/ui/components/media/media-rate-items";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import { rateLabel } from "@avazal/ui/lib/media/media-rates";
import {
  useMedia,
  useVideoPlayer,
} from "@avazal/ui/lib/media/video-player-context";

export function VideoPlayerSpeed() {
  const { actions, meta } = useVideoPlayer();
  const rate = useMedia((media) => media.rate);
  return (
    <DropdownMenu>
      <VideoPlayerButton
        className="@max-[320px]/player:hidden w-9 font-medium text-xs tabular-nums"
        data-video-speed=""
        label="Playback speed"
        render={<DropdownMenuTrigger />}
      >
        {rateLabel(rate)}
      </VideoPlayerButton>
      <DropdownMenuContent
        align="end"
        className="w-32 min-w-32"
        container={meta.container}
        side="top"
      >
        <MediaRateItems onRate={actions.setRate} rate={rate} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
