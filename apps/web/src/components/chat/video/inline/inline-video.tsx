import type {
  ChatFile,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import { Suspense, useState } from "react";
import { createPortal } from "react-dom";
import type { Box } from "@/chat/media/file-kinds";
import { VideoFrame } from "@/components/chat/video/controls/video-frame";
import { VideoHostOutlet } from "@/components/chat/video/controls/video-host";
import {
  InlineVideoPlayer,
  warmVideoPlayer,
} from "@/components/chat/video/inline/lazy-video-players";
import { VideoPoster } from "@/components/chat/video/inline/video-poster";
import { useVideoPhase } from "@/components/chat/video/playback/use-video-phase";
import { VideoFailureBlock } from "@/components/chat/video/playback/video-failure-block";
import { MediaLightbox } from "@/components/chat/video/stage/media-lightbox";
import { MediaStage } from "@/components/chat/video/stage/media-stage";
import { stageFit } from "@/components/chat/video/stage/stage-fit";

export function InlineVideo({
  box,
  file,
  href,
  message,
  thumb,
}: {
  readonly box: Box;
  readonly file: ChatFile;
  readonly href: string;
  readonly message: ChatMessage | null;
  readonly thumb: string | null;
}) {
  const video = useVideoPhase();
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const play = () => {
    if (host === null) {
      const node = document.createElement("div");
      node.className = "size-full";
      setHost(node);
    }
    video.play();
  };
  const { phase } = video;
  const poster = (
    <VideoPoster
      file={file}
      href={href}
      message={message}
      onPlay={play}
      onWarm={warmVideoPlayer}
      thumb={thumb}
    />
  );
  if (phase.kind === "failed") {
    return (
      <VideoFrame box={box} tone="failure">
        <VideoFailureBlock
          failure={phase.failure}
          file={file}
          href={href}
          onRetry={video.retry}
        />
      </VideoFrame>
    );
  }
  if (phase.kind === "poster" || host === null) {
    return (
      <VideoFrame box={box} tone="video">
        {poster}
      </VideoFrame>
    );
  }
  return (
    <>
      <VideoFrame box={box} tone="video">
        <VideoHostOutlet active={!phase.expanded} host={host} />
      </VideoFrame>
      {createPortal(
        <Suspense fallback={poster}>
          <InlineVideoPlayer
            autoPlay
            file={file}
            href={href}
            key={phase.attempt}
            message={message}
            onExpand={() => video.expand(true)}
            onFailure={video.fail}
            place={phase.expanded ? "lightbox" : "message"}
            poster={thumb}
            resumeAt={phase.resumeAt}
            src={href}
          />
        </Suspense>,
        host
      )}
      <MediaLightbox
        files={[file]}
        index={0}
        message={message}
        onClose={() => video.expand(false)}
        onIndex={() => undefined}
        open={phase.expanded}
      >
        <MediaStage>
          <div
            className="relative"
            data-lightbox-media=""
            style={stageFit(file)}
          >
            <VideoHostOutlet active={phase.expanded} host={host} />
          </div>
        </MediaStage>
      </MediaLightbox>
    </>
  );
}
