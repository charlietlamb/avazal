import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { formatSize } from "@avazal/schema/mail/content/attachment";
import { AudioPlayer } from "@avazal/ui/components/audio-player/audio-player";
import { fileTitle } from "@/chat/media/file-kinds";
import { AudioBehaviour } from "@/components/chat/audio/audio-behaviour";
import { AudioClock } from "@/components/chat/audio/audio-clock";
import { AudioDownload } from "@/components/chat/audio/audio-download";
import { SentFileChip } from "@/components/chat/files/sent-file-chip";
import { useFileHref } from "@/components/chat/surfaces/file-image";

export function AudioAttachment({ file }: { readonly file: ChatFile }) {
  const href = useFileHref()(file, "full");
  if (href === null) {
    return <SentFileChip file={file} />;
  }
  const title = fileTitle(file);
  return (
    <AudioPlayer label={title}>
      <AudioPlayer.Media preload="none" src={href} />
      <AudioPlayer.Play />
      <AudioPlayer.Details>
        <AudioPlayer.Line>
          <AudioPlayer.Title>{title}</AudioPlayer.Title>
          {file.size === null ? null : (
            <AudioPlayer.Meta>{formatSize(file.size)}</AudioPlayer.Meta>
          )}
          <AudioClock file={file} />
        </AudioPlayer.Line>
        <AudioPlayer.Scrub />
      </AudioPlayer.Details>
      <AudioPlayer.Speed />
      <AudioDownload file={file} href={href} />
      <AudioBehaviour />
    </AudioPlayer>
  );
}
