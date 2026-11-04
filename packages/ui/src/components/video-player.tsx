import { VideoPlayerAnnouncer } from "@avazal/ui/components/video-player/video-player-announcer";
import { VideoPlayerBar } from "@avazal/ui/components/video-player/video-player-bar";
import { VideoPlayerButton } from "@avazal/ui/components/video-player/video-player-button";
import { VideoPlayerExpand } from "@avazal/ui/components/video-player/video-player-expand";
import { VideoPlayerFullscreen } from "@avazal/ui/components/video-player/video-player-fullscreen";
import { VideoPlayerMedia } from "@avazal/ui/components/video-player/video-player-media";
import { VideoPlayerPlay } from "@avazal/ui/components/video-player/video-player-play";
import { VideoPlayerRoot } from "@avazal/ui/components/video-player/video-player-root";
import { VideoPlayerRow } from "@avazal/ui/components/video-player/video-player-row";
import { VideoPlayerScrub } from "@avazal/ui/components/video-player/video-player-scrub";
import { VideoPlayerSpacer } from "@avazal/ui/components/video-player/video-player-spacer";
import { VideoPlayerSpeed } from "@avazal/ui/components/video-player/video-player-speed";
import { VideoPlayerSurface } from "@avazal/ui/components/video-player/video-player-surface";
import { VideoPlayerTime } from "@avazal/ui/components/video-player/video-player-time";
import { VideoPlayerVolume } from "@avazal/ui/components/video-player/video-player-volume";

export const VideoPlayer = Object.assign(VideoPlayerRoot, {
  Announcer: VideoPlayerAnnouncer,
  Bar: VideoPlayerBar,
  Button: VideoPlayerButton,
  Expand: VideoPlayerExpand,
  Fullscreen: VideoPlayerFullscreen,
  Media: VideoPlayerMedia,
  Play: VideoPlayerPlay,
  Row: VideoPlayerRow,
  Scrub: VideoPlayerScrub,
  Spacer: VideoPlayerSpacer,
  Speed: VideoPlayerSpeed,
  Surface: VideoPlayerSurface,
  Time: VideoPlayerTime,
  Volume: VideoPlayerVolume,
});
