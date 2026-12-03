import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect, useEffectEvent } from "react";
import {
  playbackFailure,
  type VideoFailure,
} from "@/chat/media/video/video-failure";

const probe = async (src: string, signal: AbortSignal) => {
  try {
    const response = await fetch(src, {
      credentials: "include",
      headers: { Range: "bytes=0-0" },
      signal,
    });
    await response.body?.cancel();
    return response.status;
  } catch {
    return null;
  }
};

export function useFailureReport(
  src: string,
  onFailure: (failure: VideoFailure, at: number) => void
) {
  const { store } = useVideoPlayer().meta;
  const checkFailure = useEffectEvent(
    async (errorCode: number, at: number, signal: AbortSignal) => {
      const status = await probe(src, signal);
      if (!signal.aborted) {
        onFailure(playbackFailure(errorCode, status), at);
      }
    }
  );
  useEffect(() => {
    const controller = new AbortController();
    let reported = false;
    const check = () => {
      const video = store.element();
      const errorCode = video?.error?.code ?? null;
      if (errorCode === null || reported) {
        return;
      }
      reported = true;
      const at = store.get().currentTime;
      checkFailure(errorCode, at, controller.signal);
    };
    check();
    const unsubscribe = store.subscribe(check);
    return () => {
      unsubscribe();
      controller.abort();
    };
  }, [src, store]);
}
