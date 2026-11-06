import { AudioPlayerButton } from "@avazal/ui/components/audio-player/audio-player-button";
import { AudioPlayerDetails } from "@avazal/ui/components/audio-player/audio-player-details";
import { AudioPlayerLine } from "@avazal/ui/components/audio-player/audio-player-line";
import { AudioPlayerMedia } from "@avazal/ui/components/audio-player/audio-player-media";
import { AudioPlayerMeta } from "@avazal/ui/components/audio-player/audio-player-meta";
import { AudioPlayerPlay } from "@avazal/ui/components/audio-player/audio-player-play";
import { AudioPlayerRoot } from "@avazal/ui/components/audio-player/audio-player-root";
import { AudioPlayerScrub } from "@avazal/ui/components/audio-player/audio-player-scrub";
import { AudioPlayerSpeed } from "@avazal/ui/components/audio-player/audio-player-speed";
import { AudioPlayerTime } from "@avazal/ui/components/audio-player/audio-player-time";
import { AudioPlayerTitle } from "@avazal/ui/components/audio-player/audio-player-title";

export const AudioPlayer = Object.assign(AudioPlayerRoot, {
  Button: AudioPlayerButton,
  Details: AudioPlayerDetails,
  Line: AudioPlayerLine,
  Media: AudioPlayerMedia,
  Meta: AudioPlayerMeta,
  Play: AudioPlayerPlay,
  Scrub: AudioPlayerScrub,
  Speed: AudioPlayerSpeed,
  Time: AudioPlayerTime,
  Title: AudioPlayerTitle,
});
