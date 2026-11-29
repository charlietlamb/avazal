const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;
const CLOSED = 2;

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

interface EventStreamOptions<Timer> {
  readonly clearTimer: (timer: Timer) => void;
  readonly create: () => EventStreamSource;
  readonly listeners: Readonly<Record<string, (data: unknown) => void>>;
  readonly onLost?: () => void;
  readonly onMessage: (data: unknown) => void;
  readonly onOpen: () => void;
  readonly presence?: StreamPresence;
  readonly random: () => number;
  readonly setTimer: (run: () => void, delay: number) => Timer;
}

export const reconnectDelay = (attempt: number, random: number) =>
  Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt) * (0.5 + random / 2);

export const connectEventStream = <Timer>({
  clearTimer,
  create,
  listeners,
  onLost,
  onMessage,
  onOpen,
  presence,
  random,
  setTimer,
}: EventStreamOptions<Timer>) => {
  let attempt = 0;
  let timer: Timer | undefined;
  let disposed = false;
  let source: EventStreamSource | undefined;

  const present = () => presence?.present() ?? true;

  const stop = () => {
    if (timer !== undefined) {
      clearTimer(timer);
      timer = undefined;
    }
    if (source !== undefined) {
      onLost?.();
      source.close();
      source = undefined;
    }
  };

  const open = () => {
    timer = undefined;
    if (disposed || !present()) {
      return;
    }
    const opened = create();
    source = opened;
    opened.onopen = () => {
      attempt = 0;
      onOpen();
    };
    opened.onmessage = (message) => onMessage(message.data);
    for (const [type, listener] of Object.entries(listeners)) {
      opened.addEventListener(type, (event) => listener(event.data));
    }
    opened.onerror = () => {
      if (disposed) {
        return;
      }
      onLost?.();
      if (opened.readyState !== CLOSED) {
        return;
      }
      opened.close();
      source = undefined;
      timer = setTimer(open, reconnectDelay(attempt, random()));
      attempt += 1;
    };
  };

  const unsubscribe = presence?.subscribe(() => {
    if (!present()) {
      stop();
    } else if (source === undefined && timer === undefined) {
      attempt = 0;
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
