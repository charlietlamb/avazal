import { AudioPlayerButton } from "@avazal/ui/components/audio-player/audio-player-button";
import { MediaRateItems } from "@avazal/ui/components/media/media-rate-items";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import {
  useAudioMedia,
  useAudioPlayer,
} from "@avazal/ui/lib/media/audio-player-context";
import { rateLabel } from "@avazal/ui/lib/media/media-rates";

export function AudioPlayerSpeed() {
  const { actions } = useAudioPlayer();
  const rate = useAudioMedia((media) => media.rate);
  return (
    <DropdownMenu>
      <AudioPlayerButton
        className="w-8 font-medium text-xs tabular-nums"
        data-audio-speed=""
        label="Playback speed"
        render={<DropdownMenuTrigger />}
        variant="quiet"
      >
        {rateLabel(rate)}
      </AudioPlayerButton>
      <DropdownMenuContent align="end" className="w-32 min-w-32" side="top">
        <MediaRateItems onRate={actions.setRate} rate={rate} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
