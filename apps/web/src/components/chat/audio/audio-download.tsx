import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { AudioPlayer } from "@avazal/ui/components/audio-player/audio-player";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { downloadHref } from "@/chat/media/download-href";
import { fileLinkAttributes } from "@/chat/media/file-links";

export function AudioDownload({
  file,
  href,
}: {
  readonly file: ChatFile;
  readonly href: string;
}) {
  return (
    <AudioPlayer.Button
      className="invisible focus-visible:visible group-focus-within/audio:visible group-hover/audio:visible"
      data-audio-download=""
      label="Download"
      render={
        <a
          href={downloadHref(href)}
          {...fileLinkAttributes("download", file.name)}
        />
      }
      variant="quiet"
    >
      <DownloadSimpleIcon weight="bold" />
    </AudioPlayer.Button>
  );
}
