import { VideoPlayer } from "@avazal/ui/components/video-player/video-player";
import { fileTitle } from "@/chat/media/file-kinds";
import type { ChatVideoProps } from "@/components/chat/video/chat-video-props";
import { PlayerDurationPill } from "@/components/chat/video/controls/player-duration-pill";
import { VideoControls } from "@/components/chat/video/controls/video-controls";
import { VideoBehaviour } from "@/components/chat/video/playback/video-behaviour";
import { stageFit } from "@/components/chat/video/stage/stage-fit";

export default function StageVideoPlayer({
  autoPlay,
  file,
  onFailure,
  poster,
  resumeAt,
  src,
}: ChatVideoProps) {
  return (
    <div className="flex size-full items-center justify-center [container-type:size]">
      <VideoPlayer
        className="rounded-sm"
        label={fileTitle(file)}
        style={stageFit(file)}
      >
        <VideoPlayer.Media
          autoPlay={autoPlay}
          poster={poster ?? undefined}
          preload="metadata"
          src={src}
        />
        <VideoPlayer.Surface />
        <PlayerDurationPill durationMs={file.durationMs} />
        <VideoControls>
          <VideoPlayer.Fullscreen />
        </VideoControls>
        <VideoPlayer.Announcer />
        <VideoBehaviour onFailure={onFailure} resumeAt={resumeAt} src={src} />
      </VideoPlayer>
    </div>
  );
}
