import { useEffect, useRef } from "react";

const SAVE_DEBOUNCE_MS = 600;

export function useDraftAutosave({
  initial,
  save,
}: {
  readonly initial: string;
  readonly save: (body: string) => void;
}) {
  const saved = useRef(initial);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const cancel = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  const flush = () => {
    cancel();
    const body = pending.current;
    pending.current = null;
    if (body !== null && body !== saved.current) {
      saved.current = body;
      saveRef.current(body);
    }
  };

  const schedule = (body: string) => {
    pending.current = body;
    cancel();
    timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  };

  const drop = () => {
    cancel();
    pending.current = null;
  };

  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

  return { drop, schedule };
}
