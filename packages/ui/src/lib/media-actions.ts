import type { MediaStore } from "@avazal/ui/lib/media-store";

export interface MediaActions {
  readonly pause: () => void;
  readonly play: () => void;
  readonly seekBy: (seconds: number) => void;
  readonly seekTo: (seconds: number) => void;
  readonly setRate: (rate: number) => void;
  readonly setVolume: (volume: number) => void;
  readonly toggle: () => void;
  readonly toggleMuted: () => void;
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export const mediaActions = (store: MediaStore): MediaActions => {
  const run = (act: (video: HTMLVideoElement) => void) => {
    const video = store.video();
    if (video !== null) {
      act(video);
    }
  };
  const play = () =>
    run((video) => {
      video.play().catch(() => undefined);
    });
  const seekTo = (seconds: number) =>
    run((video) => {
      if (Number.isFinite(video.duration)) {
        video.currentTime = clamp(seconds, video.duration);
      }
    });
  return {
    pause: () => run((video) => video.pause()),
    play,
    seekBy: (seconds) => run((video) => seekTo(video.currentTime + seconds)),
    seekTo,
    setRate: (rate) =>
      run((video) => {
        video.playbackRate = rate;
      }),
    setVolume: (volume) =>
      run((video) => {
        video.volume = clamp(volume, 1);
        video.muted = video.volume === 0;
      }),
    toggle: () =>
      run((video) => {
        if (video.paused || video.ended) {
          play();
        } else {
          video.pause();
        }
      }),
    toggleMuted: () =>
      run((video) => {
        video.muted = !video.muted;
        if (!video.muted && video.volume === 0) {
          video.volume = 0.25;
        }
      }),
  };
};
