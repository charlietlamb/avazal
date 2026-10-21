const BASE_DELAY_MS = 1000;
const MAX_DELAY_MS = 30_000;
const CLOSED = 2;

export interface MailEventSource {
  addEventListener: (
    type: "calendar.changed" | "contacts.changed",
    listener: () => void
  ) => void;
  close: () => void;
  onerror: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onopen: ((event: Event) => void) | null;
  readonly readyState: number;
}

interface MailEventsOptions<Timer> {
  readonly clearTimer: (timer: Timer) => void;
  readonly create: () => MailEventSource;
  readonly onCalendarChanged: () => void;
  readonly onContactsChanged: () => void;
  readonly onMessage: (data: unknown) => void;
  readonly onOpen: () => void;
  readonly random: () => number;
  readonly setTimer: (run: () => void, delay: number) => Timer;
}

export const reconnectDelay = (attempt: number, random: number) =>
  Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt) * (0.5 + random / 2);

export const connectMailEvents = <Timer>({
  clearTimer,
  create,
  onCalendarChanged,
  onContactsChanged,
  onMessage,
  onOpen,
  random,
  setTimer,
}: MailEventsOptions<Timer>) => {
  let attempt = 0;
  let timer: Timer | undefined;
  let source: MailEventSource;

  const open = () => {
    timer = undefined;
    source = create();
    source.onopen = () => {
      attempt = 0;
      onOpen();
    };
    source.onmessage = (message) => onMessage(message.data);
    source.addEventListener("calendar.changed", onCalendarChanged);
    source.addEventListener("contacts.changed", onContactsChanged);
    source.onerror = () => {
      if (source.readyState !== CLOSED) {
        return;
      }
      source.close();
      timer = setTimer(open, reconnectDelay(attempt, random()));
      attempt += 1;
    };
  };

  open();
  return () => {
    if (timer !== undefined) {
      clearTimer(timer);
    }
    source.close();
  };
};
