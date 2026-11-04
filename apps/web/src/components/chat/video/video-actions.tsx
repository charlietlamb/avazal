import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { cn } from "@avazal/ui/lib/utils";
import { ArrowSquareOutIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { downloadHref } from "@/chat/download-href";
import { fileTitle } from "@/chat/file-kinds";
import { fileLinkAttributes } from "@/chat/file-links";
import { useChatDirectory } from "@/components/chat/chat-context";
import { useMessageActions } from "@/components/chat/message-actions-context";
import {
  VIDEO_ACTION,
  VIDEO_ACTIONS,
} from "@/components/chat/video/video-styles";

export function VideoActions({
  className,
  file,
  href,
  message,
}: {
  readonly className: string;
  readonly file: ChatFile;
  readonly href: string | null;
  readonly message: ChatMessage | null;
}) {
  const value = useMessageActions();
  const { capabilities } = useChatDirectory();
  const service = capabilities?.linkOut?.label ?? null;
  return (
    <span className={cn(VIDEO_ACTIONS, className)} data-video-actions="">
      {href === null ? null : (
        <a
          aria-label={`Download ${fileTitle(file)}`}
          className={VIDEO_ACTION}
          href={downloadHref(href)}
          title="Download"
          {...fileLinkAttributes("download", file.name)}
        >
          <DownloadSimpleIcon className="size-3.5" weight="bold" />
        </a>
      )}
      {message === null || value === null || service === null ? null : (
        <button
          aria-label={`Open in ${service}`}
          className={VIDEO_ACTION}
          data-video-open-in=""
          onClick={() => value.actions.openInProvider(message)}
          title={`Open in ${service}`}
          type="button"
        >
          <ArrowSquareOutIcon className="size-3.5" weight="bold" />
        </button>
      )}
    </span>
  );
}
