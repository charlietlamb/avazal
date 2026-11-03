import type { ChatFile } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { useState } from "react";
import { fitBox } from "@/chat/file-kinds";
import { useChatDirectory } from "@/components/chat/chat-context";
import { MEDIA_FRAME } from "@/components/chat/media-frame";
import { SentFileChip } from "@/components/chat/sent-file-chip";
import { useFileHref } from "@/components/chat/surfaces/file-image";

const MAX_BOX = { width: 480, height: 300 } as const;

export function VideoAttachment({ file }: { readonly file: ChatFile }) {
  const { withFiles } = useChatDirectory();
  const href = useFileHref();
  const [failed, setFailed] = useState(false);
  const source = withFiles ? href(file, "full") : null;
  if (source === null || failed) {
    return (
      <div className="mt-0.5 flex">
        <SentFileChip file={file} />
      </div>
    );
  }
  const box =
    file.imageSize === null ? MAX_BOX : fitBox(file.imageSize, MAX_BOX);
  return (
    <div
      className={cn(MEDIA_FRAME, "mt-0.5 max-w-full rounded-md bg-black")}
      style={{ width: box.width, height: box.height }}
    >
      <video
        aria-label={file.title ?? file.name}
        className="size-full object-contain"
        controls
        onError={() => setFailed(true)}
        playsInline
        poster={href(file, "thumb") ?? undefined}
        preload="metadata"
        src={source}
      >
        <track kind="captions" />
      </video>
    </div>
  );
}
