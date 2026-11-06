import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { AudioPlayer } from "@avazal/ui/components/audio-player";
import { ArrowSquareOutIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { downloadHref } from "@/chat/download-href";
import { fileLinkAttributes } from "@/chat/file-links";
import { useServiceLabel } from "@/components/chat/chat-context";
import { useMessageActions } from "@/components/chat/message-actions-context";

export function AudioActions({
  file,
  href,
  message,
}: {
  readonly file: ChatFile;
  readonly href: string;
  readonly message: ChatMessage | null;
}) {
  const value = useMessageActions();
  const service = useServiceLabel();
  return (
    <span className="flex shrink-0 items-center gap-0.5 self-start">
      <AudioPlayer.Button
        data-audio-download=""
        label="Download"
        render={
          <a
            href={downloadHref(href)}
            {...fileLinkAttributes("download", file.name)}
          />
        }
      >
        <DownloadSimpleIcon weight="bold" />
      </AudioPlayer.Button>
      {message === null || value === null || service === null ? null : (
        <AudioPlayer.Button
          data-audio-open-in=""
          label={`Open in ${service}`}
          onClick={() => value.actions.openInProvider(message)}
        >
          <ArrowSquareOutIcon weight="bold" />
        </AudioPlayer.Button>
      )}
    </span>
  );
}
