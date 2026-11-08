import { mediaActions } from "@avazal/ui/lib/media/media-actions";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { cn } from "@avazal/ui/lib/utils";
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
