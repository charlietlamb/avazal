import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect } from "react";

export function useResumeAt(seconds: number) {
  const { store } = useVideoPlayer().meta;
  useEffect(() => {
    const video = store.element();
    if (video === null || seconds <= 0) {
      return;
    }
    const seek = () => {
      video.currentTime = seconds;
    };
    if (video.readyState >= 1) {
      seek();
      return;
    }
    video.addEventListener("loadedmetadata", seek, { once: true });
    return () => video.removeEventListener("loadedmetadata", seek);
  }, [seconds, store]);
}
