import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { isImageFile, isVideoFile } from "@/chat/media/file-kinds";
import { VideoAttachment } from "@/components/chat/media/video-attachment";
import { MediaGallery } from "@/components/chat/message/media-gallery";

const isLiveVideo = (file: ChatFile) =>
  isVideoFile(file) && file.deletedAt === null;

const isMedia = (file: ChatFile) => isImageFile(file) || isLiveVideo(file);

export const isMediaFile = (file: ChatFile) =>
  isImageFile(file) || isVideoFile(file);

export function MessageMedia({ message }: { readonly message: ChatMessage }) {
  const media = message.files.filter(isMedia);
  const tombstones = message.files.filter(
    (file) => isVideoFile(file) && file.deletedAt !== null
  );
  const [only, ...rest] = media;
  const singleVideo =
    only !== undefined && rest.length === 0 && isVideoFile(only);
  return (
    <>
      {singleVideo ? <VideoAttachment file={only} message={message} /> : null}
      {media.length > 0 && !singleVideo ? (
        <MediaGallery files={media} message={message} />
      ) : null}
      {tombstones.map((file) => (
        <VideoAttachment file={file} key={file.id} message={message} />
      ))}
    </>
  );
}
