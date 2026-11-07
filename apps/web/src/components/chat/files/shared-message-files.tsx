import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { isAudioFile } from "@/chat/media/file-kinds";
import { AudioFiles } from "@/components/chat/audio/audio-files";
import { FileChips } from "@/components/chat/files/file-chips";
import { MediaGallery } from "@/components/chat/message/media-gallery";
import { isMediaFile } from "@/components/chat/message/message-media";

export function SharedMessageFiles({
  files,
  message,
}: {
  readonly files: readonly ChatFile[];
  readonly message: ChatMessage;
}) {
  const media = files.filter(isMediaFile);
  const [only, ...rest] = media;
  return (
    <>
      {only !== undefined && rest.length === 0 ? (
        <span className="truncate pt-1 text-ink-faint text-label leading-5">
          {only.name}
        </span>
      ) : null}
      {media.length === 0 ? null : (
        <MediaGallery files={media} message={message} />
      )}
      <AudioFiles files={files.filter(isAudioFile)} />
      <FileChips
        files={files.filter(
          (file) => !(isMediaFile(file) || isAudioFile(file))
        )}
      />
    </>
  );
}
