import type { MediaStore } from "@avazal/ui/lib/media/media-store";
import { useEffect } from "react";
import {
  claimPlayback,
  releasePlayback,
} from "@/chat/media/video/video-session";

export function useOnePlaying(store: MediaStore, pause: () => void) {
  useEffect(() => {
    const id = Symbol("media");
    const stop = store.subscribe(() => {
      if (store.get().paused) {
        releasePlayback(id);
      } else {
        claimPlayback(id, pause);
      }
    });
    return () => {
      stop();
      releasePlayback(id);
    };
  }, [pause, store]);
}
