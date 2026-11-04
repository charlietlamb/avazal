import { useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import { useEffect } from "react";
import { claimPlayback, releasePlayback } from "@/chat/video-session";

export function useOnePlaying() {
  const { actions, meta } = useVideoPlayer();
  useEffect(() => {
    const id = Symbol("video");
    const stop = meta.store.subscribe(() => {
      if (meta.store.get().paused) {
        releasePlayback(id);
      } else {
        claimPlayback(id, actions.pause);
      }
    });
    return () => {
      stop();
      releasePlayback(id);
    };
  }, [actions.pause, meta.store]);
}
