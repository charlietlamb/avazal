import type { MediaStore } from "@avazal/ui/lib/media/media-store";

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
  const run = (act: (element: HTMLMediaElement) => void) => {
    const element = store.element();
    if (element !== null) {
      act(element);
    }
  };
  const play = () =>
    run((element) => {
      element.play().catch(() => undefined);
    });
  const seekTo = (seconds: number) =>
    run((element) => {
      if (Number.isFinite(element.duration)) {
        element.currentTime = clamp(seconds, element.duration);
      }
    });
  return {
    pause: () => run((element) => element.pause()),
    play,
    seekBy: (seconds) =>
      run((element) => seekTo(element.currentTime + seconds)),
    seekTo,
    setRate: (rate) =>
      run((element) => {
        element.playbackRate = rate;
      }),
    setVolume: (volume) =>
      run((element) => {
        element.volume = clamp(volume, 1);
        element.muted = element.volume === 0;
      }),
    toggle: () =>
      run((element) => {
        if (element.paused || element.ended) {
          play();
        } else {
          element.pause();
        }
      }),
    toggleMuted: () =>
      run((element) => {
        element.muted = !element.muted;
        if (!element.muted && element.volume === 0) {
          element.volume = 0.25;
        }
      }),
  };
};
