import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { videoBox } from "@/chat/media/video/video-box";
import { knownFailure } from "@/chat/media/video/video-failure";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { VideoFrame } from "@/components/chat/video/controls/video-frame";
import { InlineVideo } from "@/components/chat/video/inline/inline-video";
import { VideoFailureBlock } from "@/components/chat/video/playback/video-failure-block";

export function VideoAttachment({
  file,
  message,
}: {
  readonly file: ChatFile;
  readonly message: ChatMessage | null;
}) {
  const fileHref = useFileHref();
  const href = fileHref(file, "full");
  const failure = knownFailure(file);
  const box = videoBox(file);
  if (failure !== null || href === null) {
    return (
      <VideoFrame box={box} tone="failure">
        <VideoFailureBlock
          failure={failure ?? "unavailable"}
          file={file}
          href={href}
        />
      </VideoFrame>
    );
  }
  return (
    <InlineVideo
      box={box}
      file={file}
      href={href}
      message={message}
      thumb={fileHref(file, "thumb")}
    />
  );
}
