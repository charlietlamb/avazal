import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { AudioPlayer } from "@avazal/ui/components/audio-player";
import { fileTitle } from "@/chat/file-kinds";
import { AudioActions } from "@/components/chat/audio/audio-actions";
import { AudioBehaviour } from "@/components/chat/audio/audio-behaviour";
import { AudioMeta } from "@/components/chat/audio/audio-meta";
import { SentFileChip } from "@/components/chat/sent-file-chip";
import { useFileHref } from "@/components/chat/surfaces/file-image";

export function AudioAttachment({
  file,
  message,
}: {
  readonly file: ChatFile;
  readonly message: ChatMessage | null;
}) {
  const href = useFileHref()(file, "full");
  if (href === null) {
    return <SentFileChip file={file} />;
  }
  const title = fileTitle(file);
  return (
    <AudioPlayer label={title}>
      <AudioPlayer.Media preload="none" src={href} />
      <AudioPlayer.Header>
        <AudioPlayer.Play />
        <AudioPlayer.Details>
          <AudioPlayer.Title>{title}</AudioPlayer.Title>
          <AudioMeta file={file} />
        </AudioPlayer.Details>
        <AudioActions file={file} href={href} message={message} />
      </AudioPlayer.Header>
      <AudioPlayer.Row>
        <AudioPlayer.Scrub />
        <AudioPlayer.Time />
        <AudioPlayer.Speed />
      </AudioPlayer.Row>
      <AudioBehaviour />
    </AudioPlayer>
  );
}
