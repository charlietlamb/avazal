import { backoffDelay } from "@avazal/schema/http/backoff";
import { connectivity } from "@/lib/network/connectivity";

const STABLE_MS = 30_000;

export interface EventStreamSource {
  addEventListener: (
    type: string,
    listener: (event: MessageEvent) => void
  ) => void;
  close: () => void;
  onerror: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onopen: ((event: Event) => void) | null;
  readonly readyState: number;
}

export interface StreamPresence {
  readonly present: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface StreamClock {
  readonly clearTimer: (timer: unknown) => void;
  readonly now: () => number;
  readonly random: () => number;
  readonly setTimer: (run: () => void, delay: number) => unknown;
}

const BROWSER_CLOCK: StreamClock = {
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
  now: Date.now,
  random: Math.random,
  setTimer: (run, delay) => setTimeout(run, delay),
};

interface EventStreamOptions {
  readonly clock?: StreamClock;
  readonly create: () => EventStreamSource;
  readonly listeners: Readonly<Record<string, (data: unknown) => void>>;
  readonly onLost?: () => void;
  readonly onMessage: (data: unknown) => void;
  readonly onOpen: () => void;
  readonly presence?: StreamPresence;
}

export const connectEventStream = ({
  clock = BROWSER_CLOCK,
  create,
  listeners,
  onLost,
  onMessage,
  onOpen,
  presence,
}: EventStreamOptions) => {
  let attempt = 0;
  let openedAt: number | undefined;
  let timer: unknown;
  let disposed = false;
  let source: EventStreamSource | undefined;

  const present = () => presence?.present() ?? true;

  const clearPending = () => {
    if (timer !== undefined) {
      clock.clearTimer(timer);
      timer = undefined;
    }
  };

  const drop = (dropped: EventStreamSource) => {
    source = undefined;
    onLost?.();
    dropped.close();
    if (openedAt !== undefined && clock.now() - openedAt >= STABLE_MS) {
      attempt = 0;
    }
    openedAt = undefined;
  };

  const stop = () => {
    clearPending();
    if (source !== undefined) {
      drop(source);
    }
  };

  const open = () => {
    timer = undefined;
    if (disposed || !present()) {
      return;
    }
    const opened = create();
    source = opened;
    const active = () => source === opened && !disposed;
    opened.onopen = () => {
      if (!active()) {
        return;
      }
      openedAt = clock.now();
      connectivity.reached();
      onOpen();
    };
    const read =
      (listener: (data: unknown) => void) => (event: MessageEvent) => {
        if (active()) {
          listener(event.data);
        }
      };
    opened.onmessage = read(onMessage);
    for (const [type, listener] of Object.entries(listeners)) {
      opened.addEventListener(type, read(listener));
    }
    opened.onerror = () => {
      if (!active()) {
        return;
      }
      drop(opened);
      timer = clock.setTimer(open, backoffDelay(attempt, clock.random()));
      attempt += 1;
    };
  };

  const unsubscribe = presence?.subscribe(() => {
    if (!present()) {
      stop();
    } else if (source === undefined && timer === undefined) {
      open();
    }
  });

  open();
  return () => {
    disposed = true;
    unsubscribe?.();
    stop();
  };
};
