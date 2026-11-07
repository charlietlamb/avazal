import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { useEffect } from "react";
import {
  readVideoPreferences,
  saveVideoPreferences,
} from "@/chat/media/video/video-preferences";

export function useRememberedPreferences() {
  const { store } = useVideoPlayer().meta;
  useEffect(() => {
    const video = store.element();
    if (video === null) {
      return;
    }
    const saved = readVideoPreferences();
    video.volume = saved.volume;
    video.muted = saved.muted;
    video.defaultPlaybackRate = saved.rate;
    video.playbackRate = saved.rate;
    const save = () =>
      saveVideoPreferences({
        muted: video.muted,
        rate: video.playbackRate,
        volume: video.volume,
      });
    const keepRate = () => {
      video.defaultPlaybackRate = video.playbackRate;
      save();
    };
    video.addEventListener("volumechange", save);
    video.addEventListener("ratechange", keepRate);
    return () => {
      video.removeEventListener("volumechange", save);
      video.removeEventListener("ratechange", keepRate);
    };
  }, [store]);
}
