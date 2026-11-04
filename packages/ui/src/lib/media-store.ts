export interface MediaSnapshot {
  readonly bufferedEnd: number;
  readonly currentTime: number;
  readonly duration: number;
  readonly ended: boolean;
  readonly errorCode: number | null;
  readonly muted: boolean;
  readonly paused: boolean;
  readonly rate: number;
  readonly seeking: boolean;
  readonly started: boolean;
  readonly volume: number;
  readonly waiting: boolean;
}

export const IDLE_MEDIA: MediaSnapshot = {
  bufferedEnd: 0,
  currentTime: 0,
  duration: 0,
  ended: false,
  errorCode: null,
  muted: false,
  paused: true,
  rate: 1,
  seeking: false,
  started: false,
  volume: 1,
  waiting: false,
};

const EVENTS = [
  "durationchange",
  "emptied",
  "ended",
  "error",
  "loadedmetadata",
  "loadstart",
  "pause",
  "play",
  "playing",
  "progress",
  "ratechange",
  "seeked",
  "seeking",
  "timeupdate",
  "volumechange",
  "waiting",
  "canplay",
] as const;

type MediaEvent = (typeof EVENTS)[number];

const WAITS: ReadonlySet<MediaEvent> = new Set([
  "waiting",
  "play",
  "loadstart",
]);
const SETTLES: ReadonlySet<MediaEvent> = new Set([
  "playing",
  "pause",
  "error",
  "canplay",
  "emptied",
]);

const bufferedEnd = (video: HTMLVideoElement) => {
  const ranges = video.buffered;
  for (let index = ranges.length - 1; index >= 0; index--) {
    if (ranges.start(index) <= video.currentTime + 0.5) {
      return ranges.end(index);
    }
  }
  return 0;
};

const finite = (value: number) => (Number.isFinite(value) ? value : 0);

const read = (
  video: HTMLVideoElement,
  previous: MediaSnapshot,
  event: MediaEvent | null
): MediaSnapshot => {
  const waitsNow = event !== null && WAITS.has(event);
  const settlesNow = event !== null && SETTLES.has(event);
  const waiting = waitsNow
    ? !video.paused && video.readyState < 3
    : previous.waiting && !settlesNow;
  return {
    bufferedEnd: bufferedEnd(video),
    currentTime: finite(video.currentTime),
    duration: finite(video.duration),
    ended: video.ended,
    errorCode: video.error?.code ?? null,
    muted: video.muted,
    paused: video.paused,
    rate: video.playbackRate,
    seeking: video.seeking,
    started:
      event === "emptied"
        ? false
        : previous.started || event === "playing" || video.currentTime > 0,
    volume: video.volume,
    waiting: waiting && !video.paused,
  };
};

export interface MediaStore {
  readonly attach: (video: HTMLVideoElement | null) => void;
  readonly get: () => MediaSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
  readonly video: () => HTMLVideoElement | null;
}

export const createMediaStore = (): MediaStore => {
  let video: HTMLVideoElement | null = null;
  let snapshot = IDLE_MEDIA;
  const listeners = new Set<() => void>();
  const update = (event: MediaEvent | null) => {
    snapshot = video === null ? IDLE_MEDIA : read(video, snapshot, event);
    for (const listener of listeners) {
      listener();
    }
  };
  const handlers = EVENTS.map((name) => [name, () => update(name)] as const);
  return {
    attach: (next) => {
      for (const [name, handler] of handlers) {
        video?.removeEventListener(name, handler);
      }
      video = next;
      for (const [name, handler] of handlers) {
        video?.addEventListener(name, handler);
      }
      update(null);
    },
    get: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    video: () => video,
  };
};
