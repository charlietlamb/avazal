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

interface EventStreamOptions<Timer> {
  readonly clearTimer: (timer: Timer) => void;
  readonly create: () => EventStreamSource;
  readonly listeners: Readonly<Record<string, (data: unknown) => void>>;
  readonly onMessage: (data: unknown) => void;
  readonly onOpen: () => void;
  readonly random: () => number;
  readonly setTimer: (run: () => void, delay: number) => Timer;
}

export const reconnectDelay = (attempt: number, random: number) =>
  Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt) * (0.5 + random / 2);

export const connectEventStream = <Timer>({
  clearTimer,
  create,
  listeners,
  onMessage,
  onOpen,
  random,
  setTimer,
}: EventStreamOptions<Timer>) => {
  let attempt = 0;
  let timer: Timer | undefined;
  let disposed = false;
  let source: EventStreamSource;

  const open = () => {
    timer = undefined;
    if (disposed) {
      return;
    }
    source = create();
    source.onopen = () => {
      attempt = 0;
      onOpen();
    };
    source.onmessage = (message) => onMessage(message.data);
    for (const [type, listener] of Object.entries(listeners)) {
      source.addEventListener(type, (event) => listener(event.data));
    }
    source.onerror = () => {
      if (disposed || source.readyState !== CLOSED) {
        return;
      }
      source.close();
      timer = setTimer(open, reconnectDelay(attempt, random()));
      attempt += 1;
    };
  };

  open();
  return () => {
    disposed = true;
    if (timer !== undefined) {
      clearTimer(timer);
    }
    source.close();
  };
};
