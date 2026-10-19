const SAVE_DEBOUNCE_MS = 600;

export const makeAutosave = ({
  delayMs = SAVE_DEBOUNCE_MS,
  initial,
  save,
}: {
  readonly delayMs?: number;
  readonly initial: string;
  readonly save: (body: string) => Promise<void>;
}) => {
  let saved = initial;
  let pending: string | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inFlight: Promise<void> = Promise.resolve();

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    cancel();
    const body = pending;
    pending = null;
    if (body !== null && body !== saved) {
      saved = body;
      inFlight = inFlight.then(() => save(body)).catch(() => undefined);
    }
    return inFlight;
  };

  const schedule = (body: string) => {
    pending = body;
    cancel();
    timer = setTimeout(flush, delayMs);
  };

  const drop = () => {
    cancel();
    pending = null;
  };

  return { drop, flush, schedule };
};
