import { announcement } from "@avazal/ui/lib/media/media-announcement";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect, useRef } from "react";

export function VideoPlayerAnnouncer() {
  const { store } = useVideoPlayer().meta;
  const region = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    let previous = store.get();
    return store.subscribe(() => {
      const next = store.get();
      const text = announcement(previous, next);
      previous = next;
      if (text !== null && region.current !== null) {
        region.current.textContent = text;
      }
    });
  }, [store]);
  return (
    <span
      aria-live="polite"
      className="sr-only"
      data-video-announcer=""
      ref={region}
      role="status"
    />
  );
}
