import { cn } from "@avazal/ui/lib/utils";
import { useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import type { ComponentProps } from "react";

export function VideoPlayerMedia({
  className,
  ...props
}: Omit<ComponentProps<"video">, "ref" | "controls" | "children">) {
  const { store } = useVideoPlayer().meta;
  return (
    <video
      className={cn("size-full object-contain", className)}
      disablePictureInPicture
      playsInline
      ref={store.attach}
      {...props}
    />
  );
}
