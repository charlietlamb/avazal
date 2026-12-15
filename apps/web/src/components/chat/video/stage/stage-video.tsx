import type { ChatFile } from "@avazal/schema/chat/messages/message";
import { knownFailure } from "@/chat/media/video/video-failure";
import { useFileHref } from "@/components/chat/surfaces/file-image";
import { StageVideoPlayer } from "@/components/chat/video/inline/lazy-video-players";
import { useVideoPhase } from "@/components/chat/video/playback/use-video-phase";
import { VideoFailureBlock } from "@/components/chat/video/playback/video-failure-block";
import { MediaStage } from "@/components/chat/video/stage/media-stage";
import { stageFit } from "@/components/chat/video/stage/stage-fit";

export function StageVideo({
  autoPlay,
  file,
}: {
  readonly autoPlay: boolean;
  readonly file: ChatFile;
}) {
  const fileHref = useFileHref();
  const href = fileHref(file, "full");
  const video = useVideoPhase();
  const { phase } = video;
  const failure =
    knownFailure(file) ??
    (href === null ? "unavailable" : null) ??
    (phase.kind === "failed" ? phase.failure : null);
  if (failure !== null || href === null) {
    return (
      <MediaStage>
        <div
          className="overflow-hidden rounded-md"
          data-lightbox-media=""
          style={stageFit(file)}
        >
          <VideoFailureBlock
            failure={failure ?? "unavailable"}
            file={file}
            href={href}
            onRetry={video.retry}
          />
        </div>
      </MediaStage>
    );
  }
  return (
    <StageVideoPlayer
      autoPlay={autoPlay}
      file={file}
      key={phase.kind === "poster" ? 0 : phase.attempt}
      onFailure={video.fail}
      poster={fileHref(file, "thumb")}
      resumeAt={phase.kind === "poster" ? 0 : phase.resumeAt}
      src={href}
    />
  );
}
