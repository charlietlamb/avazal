import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { fileTitle } from "@/chat/media/file-kinds";
import {
  MEDIA_FRAME,
  MEDIA_TILE_FOCUS,
} from "@/components/chat/media/media-frame";
import { MediaOverlayButton } from "@/components/chat/media/media-overlay-button";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { VideoThumb } from "@/components/chat/video/inline/video-thumb";

export function VideoTile({
  children,
  className,
  file,
  onOpen,
}: {
  readonly children: ReactNode;
  readonly className: string;
  readonly file: ChatFile;
  readonly onOpen: () => void;
}) {
  const thumb = useFileHref()(file, "thumb");
  return (
    <div
      className={cn(
        MEDIA_FRAME,
        "shrink-0 bg-black",
        MEDIA_TILE_FOCUS,
        className
      )}
      data-video-tile=""
    >
      <VideoThumb
        file={file}
        fit="cover"
        showBadge={children === null}
        thumb={thumb}
      />
      <MediaOverlayButton
        aria-label={`Play ${fileTitle(file)}`}
        onClick={onOpen}
      />
      {children}
    </div>
  );
}
