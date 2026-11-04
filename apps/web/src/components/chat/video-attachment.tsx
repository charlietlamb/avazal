import type { ChatFile, ChatMessage } from "@avazal/schema/chat-message";
import { videoBox } from "@/chat/video-box";
import { knownFailure } from "@/chat/video-failure";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { InlineVideo } from "@/components/chat/video/inline-video";
import { VideoFailureBlock } from "@/components/chat/video/video-failure-block";
import { VideoFrame } from "@/components/chat/video/video-frame";

export function VideoAttachment({
  file,
  message,
}: {
  readonly file: ChatFile;
  readonly message: ChatMessage | null;
}) {
  const fileHref = useFileHref();
  const href = fileHref(file, "full");
  const failure = knownFailure(file) ?? (href === null ? "unavailable" : null);
  const box = videoBox(file);
  if (failure !== null || href === null) {
    return (
      <VideoFrame box={box} tone="failure">
        <VideoFailureBlock
          failure={failure ?? "unavailable"}
          file={file}
          href={href}
          onRetry={() => undefined}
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
