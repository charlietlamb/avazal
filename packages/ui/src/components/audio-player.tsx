import { AudioPlayerButton } from "@avazal/ui/components/audio-player/audio-player-button";
import { AudioPlayerDetails } from "@avazal/ui/components/audio-player/audio-player-details";
import { AudioPlayerHeader } from "@avazal/ui/components/audio-player/audio-player-header";
import { AudioPlayerMedia } from "@avazal/ui/components/audio-player/audio-player-media";
import { AudioPlayerMeta } from "@avazal/ui/components/audio-player/audio-player-meta";
import { AudioPlayerPlay } from "@avazal/ui/components/audio-player/audio-player-play";
import { AudioPlayerRoot } from "@avazal/ui/components/audio-player/audio-player-root";
import { AudioPlayerRow } from "@avazal/ui/components/audio-player/audio-player-row";
import { AudioPlayerScrub } from "@avazal/ui/components/audio-player/audio-player-scrub";
import { AudioPlayerSpeed } from "@avazal/ui/components/audio-player/audio-player-speed";
import { AudioPlayerTime } from "@avazal/ui/components/audio-player/audio-player-time";
import { AudioPlayerTitle } from "@avazal/ui/components/audio-player/audio-player-title";

export const AudioPlayer = Object.assign(AudioPlayerRoot, {
  Button: AudioPlayerButton,
  Details: AudioPlayerDetails,
  Header: AudioPlayerHeader,
  Media: AudioPlayerMedia,
  Meta: AudioPlayerMeta,
  Play: AudioPlayerPlay,
  Row: AudioPlayerRow,
  Scrub: AudioPlayerScrub,
  Speed: AudioPlayerSpeed,
  Time: AudioPlayerTime,
  Title: AudioPlayerTitle,
});
