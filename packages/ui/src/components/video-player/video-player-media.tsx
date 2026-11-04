import { mediaActions } from "@avazal/ui/lib/media-actions";
import { cn } from "@avazal/ui/lib/utils";
import { useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import { type ComponentProps, useEffect } from "react";

export function VideoPlayerMedia({
  autoPlay = false,
  className,
  ...props
}: Omit<ComponentProps<"video">, "ref" | "controls" | "children">) {
  const { store } = useVideoPlayer().meta;
  useEffect(() => {
    if (autoPlay) {
      mediaActions(store).play();
    }
  }, [autoPlay, store]);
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
