export const SAVE_DEBOUNCE_MS = 600;

const keyOf = (value: unknown) => JSON.stringify(value);

export const makeAutosave = <T>({
  delayMs = SAVE_DEBOUNCE_MS,
  initial,
  onError = () => undefined,
  save,
}: {
  readonly delayMs?: number;
  readonly initial: T;
  readonly onError?: (error: unknown) => void;
  readonly save: (value: T) => Promise<void>;
}) => {
  let handlers = { save, onError };
  let saved = keyOf(initial);
  let pending: T | null = null;
  let saving = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> = Promise.resolve();

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const write = (value: T) => {
    const previous = saved;
    const key = keyOf(value);
    saved = key;
    saving += 1;
    inFlight = inFlight
      .then(() => handlers.save(value))
      .catch((error: unknown) => {
        if (saved === key) {
          saved = previous;
          pending ??= value;
        }
        handlers.onError(error);
      })
      .finally(() => {
        saving -= 1;
      });
  };

  const flush = () => {
    cancel();
    const value = pending;
    pending = null;
    if (value !== null && keyOf(value) !== saved) {
      write(value);
    }
    return inFlight;
  };

  const schedule = (value: T) => {
    pending = value;
    cancel();
    timer = setTimeout(flush, delayMs);
  };

  const drop = () => {
    cancel();
    pending = null;
  };

  const unsaved = () =>
    saving > 0 || (pending !== null && keyOf(pending) !== saved);

  return {
    drop,
    flush,
    schedule,
    unsaved,
    setHandlers: (next: typeof handlers) => {
      handlers = next;
    },
  };
};
