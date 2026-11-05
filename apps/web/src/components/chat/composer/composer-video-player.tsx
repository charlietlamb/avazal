import { VideoPlayer } from "@avazal/ui/components/video-player";
import { useState } from "react";
import { ratioFit, WIDE } from "@/components/chat/video/stage-fit";
import { VideoControls } from "@/components/chat/video/video-controls";

/* A local file has no stored size, so the frame takes its ratio from the metadata. */
export default function ComposerVideoPlayer({
  label,
  src,
}: {
  readonly label: string;
  readonly src: string;
}) {
  const [ratio, setRatio] = useState(WIDE);
  return (
    <div className="flex size-full items-center justify-center [container-type:size]">
      <VideoPlayer className="rounded-sm" label={label} style={ratioFit(ratio)}>
        <VideoPlayer.Media
          autoPlay
          onLoadedMetadata={(event) => {
            const { videoHeight, videoWidth } = event.currentTarget;
            if (videoHeight > 0) {
              setRatio(videoWidth / videoHeight);
            }
          }}
          preload="metadata"
          src={src}
        />
        <VideoPlayer.Surface />
        <VideoControls>
          <VideoPlayer.Fullscreen />
        </VideoControls>
        <VideoPlayer.Announcer />
      </VideoPlayer>
    </div>
  );
}
