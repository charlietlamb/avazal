import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import { MEDIA_RATES, rateLabel } from "@avazal/ui/lib/media-rates";
import { useMedia, useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import { CheckIcon } from "@phosphor-icons/react";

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
        <DropdownMenuGroup>
          <DropdownMenuLabel>Speed</DropdownMenuLabel>
          {MEDIA_RATES.map((option) => (
            <DropdownMenuItem
              key={option}
              onClick={() => actions.setRate(option)}
            >
              <span className="flex-1 tabular-nums">{rateLabel(option)}</span>
              {option === rate ? (
                <CheckIcon aria-label="Current speed" className="size-3.5" />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
