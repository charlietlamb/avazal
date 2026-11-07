import { VideoPlayer } from "@avazal/ui/components/video-player/video-player";
import type { ReactNode } from "react";

export function VideoControls({ children }: { readonly children: ReactNode }) {
  return (
    <VideoPlayer.Bar>
      <VideoPlayer.Scrub />
      <VideoPlayer.Row>
        <VideoPlayer.Play />
        <VideoPlayer.Time />
        <VideoPlayer.Spacer />
        <VideoPlayer.Speed />
        <VideoPlayer.Volume />
        {children}
      </VideoPlayer.Row>
    </VideoPlayer.Bar>
  );
}
