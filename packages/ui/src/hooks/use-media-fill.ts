import type { MediaStore } from "@avazal/ui/lib/media-store";
import { type RefObject, useEffect } from "react";

const fraction = (part: number, whole: number) =>
  whole > 0 ? String(Math.min(1, Math.max(0, part / whole))) : "0";

export function useMediaFill(
  store: MediaStore,
  target: RefObject<HTMLElement | null>,
  live: boolean
) {
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const element = target.current;
      const video = store.video();
      if (element === null || video === null) {
        return;
      }
      const media = store.get();
      element.style.setProperty(
        "--fill",
        fraction(video.currentTime, media.duration)
      );
      element.style.setProperty(
        "--buffer",
        fraction(media.bufferedEnd, media.duration)
      );
    };
    const loop = () => {
      paint();
      frame = requestAnimationFrame(loop);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      paint();
      if (live && !store.get().paused) {
        frame = requestAnimationFrame(loop);
      }
    };
    sync();
    const stop = store.subscribe(sync);
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [live, store, target]);
}
