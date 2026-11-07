import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import { fileTitle } from "@/chat/media/file-kinds";
import { MEDIA_FRAME } from "@/components/chat/media/media-frame";
import { PlayBadge } from "@/components/chat/media/play-badge";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { VideoDurationPill } from "@/components/chat/video/controls/video-duration-pill";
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
        "shrink-0 bg-black has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring/30",
        className
      )}
      data-video-tile=""
    >
      <VideoThumb file={file} fit="cover" thumb={thumb}>
        {children === null ? (
          <>
            <PlayBadge />
            <VideoDurationPill durationMs={file.durationMs} />
          </>
        ) : null}
      </VideoThumb>
      <button
        aria-label={`Play ${fileTitle(file)}`}
        className="absolute inset-0 outline-none"
        onClick={onOpen}
        type="button"
      />
      {children}
    </div>
  );
}
