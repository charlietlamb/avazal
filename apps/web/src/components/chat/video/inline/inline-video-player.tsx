import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { VideoPlayer } from "@avazal/ui/components/video-player/video-player";
import {
  MEDIA_CHROME,
  MEDIA_SHOWN,
} from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import { fileTitle } from "@/chat/media/file-kinds";
import type { ChatVideoProps } from "@/components/chat/video/chat-video-props";
import { PlayerDurationPill } from "@/components/chat/video/controls/player-duration-pill";
import { VideoActions } from "@/components/chat/video/controls/video-actions";
import { VideoControls } from "@/components/chat/video/controls/video-controls";
import { VideoBehaviour } from "@/components/chat/video/playback/video-behaviour";

export default function InlineVideoPlayer({
  autoPlay,
  file,
  href,
  message,
  onExpand,
  onFailure,
  place,
  poster,
  resumeAt,
  src,
}: ChatVideoProps & {
  readonly href: string | null;
  readonly message: ChatMessage | null;
  readonly onExpand: () => void;
  readonly place: "message" | "lightbox";
}) {
  return (
    <VideoPlayer
      className="size-full"
      label={fileTitle(file)}
      onExpand={place === "message" ? onExpand : undefined}
    >
      <VideoPlayer.Media
        autoPlay={autoPlay}
        poster={poster ?? undefined}
        preload="none"
        src={src}
      />
      <VideoPlayer.Surface />
      <PlayerDurationPill durationMs={file.durationMs} />
      {place === "message" ? (
        <VideoActions
          className={cn(MEDIA_CHROME, MEDIA_SHOWN, "focus-within:opacity-100")}
          file={file}
          href={href}
          message={message}
        />
      ) : null}
      <VideoControls>
        {place === "message" ? (
          <VideoPlayer.Expand />
        ) : (
          <VideoPlayer.Fullscreen />
        )}
      </VideoControls>
      <VideoPlayer.Announcer />
      <VideoBehaviour onFailure={onFailure} resumeAt={resumeAt} src={src} />
    </VideoPlayer>
  );
}
