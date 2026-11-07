import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect } from "react";

export function usePauseOffscreen() {
  const { actions, meta } = useVideoPlayer();
  useEffect(() => {
    const element = meta.container.current;
    if (element === null || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (
        entry !== undefined &&
        !entry.isIntersecting &&
        !meta.store.get().paused
      ) {
        actions.pause();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [actions.pause, meta.container, meta.store]);
}
