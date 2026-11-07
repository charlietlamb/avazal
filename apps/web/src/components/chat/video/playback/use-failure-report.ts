import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect, useEffectEvent } from "react";
import {
  playbackFailure,
  type VideoFailure,
} from "@/chat/media/video/video-failure";

const probe = async (src: string) => {
  try {
    const response = await fetch(src, {
      credentials: "include",
      headers: { Range: "bytes=0-0" },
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
  const report = useEffectEvent((failure: VideoFailure, at: number) =>
    onFailure(failure, at)
  );
  useEffect(() => {
    let reported = false;
    const check = () => {
      const video = store.element();
      const errorCode = video?.error?.code ?? null;
      if (errorCode === null || reported) {
        return;
      }
      reported = true;
      const at = store.get().currentTime;
      probe(src).then((status) =>
        report(playbackFailure(errorCode, status), at)
      );
    };
    check();
    return store.subscribe(check);
  }, [src, store]);
}
