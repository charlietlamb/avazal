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

const bufferedEnd = (element: HTMLMediaElement) => {
  const ranges = element.buffered;
  for (let index = ranges.length - 1; index >= 0; index--) {
    if (ranges.start(index) <= element.currentTime + 0.5) {
      return ranges.end(index);
    }
  }
  return 0;
};

const finite = (value: number) => (Number.isFinite(value) ? value : 0);

const read = (
  element: HTMLMediaElement,
  previous: MediaSnapshot,
  event: MediaEvent | null
): MediaSnapshot => {
  const waitsNow = event !== null && WAITS.has(event);
  const settlesNow = event !== null && SETTLES.has(event);
  const waiting = waitsNow
    ? !element.paused && element.readyState < 3
    : previous.waiting && !settlesNow;
  return {
    bufferedEnd: bufferedEnd(element),
    currentTime: finite(element.currentTime),
    duration: finite(element.duration),
    ended: element.ended,
    errorCode: element.error?.code ?? null,
    muted: element.muted,
    paused: element.paused,
    rate: element.playbackRate,
    seeking: element.seeking,
    started:
      event === "emptied"
        ? false
        : previous.started || event === "playing" || element.currentTime > 0,
    volume: element.volume,
    waiting: waiting && !element.paused,
  };
};

export interface MediaStore {
  readonly attach: (element: HTMLMediaElement | null) => void;
  readonly element: () => HTMLMediaElement | null;
  readonly get: () => MediaSnapshot;
  readonly subscribe: (listener: () => void) => () => void;
}

export const createMediaStore = (): MediaStore => {
  let element: HTMLMediaElement | null = null;
  let snapshot = IDLE_MEDIA;
  const listeners = new Set<() => void>();
  const update = (event: MediaEvent | null) => {
    snapshot = element === null ? IDLE_MEDIA : read(element, snapshot, event);
    for (const listener of listeners) {
      listener();
    }
  };
  const handlers = EVENTS.map((name) => [name, () => update(name)] as const);
  return {
    attach: (next) => {
      for (const [name, handler] of handlers) {
        element?.removeEventListener(name, handler);
      }
      element = next;
      for (const [name, handler] of handlers) {
        element?.addEventListener(name, handler);
      }
      update(null);
    },
    get: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    element: () => element,
  };
};
