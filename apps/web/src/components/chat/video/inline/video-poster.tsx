import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { fileTitle } from "@/chat/media/file-kinds";
import { MediaOverlayButton } from "@/components/chat/media/media-overlay-button";
import { VideoActions } from "@/components/chat/video/controls/video-actions";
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
      <MediaOverlayButton
        aria-label={`Play ${fileTitle(file)}`}
        className="focus-visible:ring-2 focus-visible:ring-media-ink/70 focus-visible:ring-inset"
        onClick={onPlay}
        onFocus={onWarm}
      >
        <VideoThumb file={file} fit="contain" thumb={thumb} />
      </MediaOverlayButton>
      <VideoActions
        className="opacity-0 group-focus-within/video:opacity-100 group-hover/video:opacity-100"
        file={file}
        href={href}
        message={message}
      />
    </div>
  );
}
