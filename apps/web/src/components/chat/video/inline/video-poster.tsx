import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { fileTitle } from "@/chat/media/file-kinds";
import { PlayBadge } from "@/components/chat/media/play-badge";
import { VideoActions } from "@/components/chat/video/controls/video-actions";
import { VideoDurationPill } from "@/components/chat/video/controls/video-duration-pill";
import { VideoThumb } from "@/components/chat/video/inline/video-thumb";

export function VideoPoster({
  file,
  href,
  message,
  onPlay,
  onWarm,
  thumb,
}: {
  readonly file: ChatFile;
  readonly href: string | null;
  readonly message: ChatMessage | null;
  readonly onPlay: () => void;
  readonly onWarm: () => void;
  readonly thumb: string | null;
}) {
  return (
    <div
      className="group/video relative size-full"
      data-video-poster=""
      onPointerEnter={onWarm}
    >
      <button
        aria-label={`Play ${fileTitle(file)}`}
        className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-media-ink/70 focus-visible:ring-inset"
        onClick={onPlay}
        onFocus={onWarm}
        type="button"
      >
        <VideoThumb file={file} fit="contain" thumb={thumb}>
          <PlayBadge />
          <VideoDurationPill durationMs={file.durationMs} />
        </VideoThumb>
      </button>
      <VideoActions
        className="opacity-0 group-focus-within/video:opacity-100 group-hover/video:opacity-100"
        file={file}
        href={href}
        message={message}
      />
    </div>
  );
}
