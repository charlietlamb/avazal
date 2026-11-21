import { useEffect, useRef, useState } from "react";

const COMMIT_DELAY_MS = 200;

export function useSearchDraft({
  onQuery,
  onSubmit,
  query,
}: {
  readonly onQuery: (query: string) => void;
  readonly onSubmit: (query: string) => string;
  readonly query: string;
}) {
  const [draft, setDraft] = useState(query);
  const [seen, setSeen] = useState(query);
  const committed = useRef(query);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (seen !== query) {
    setSeen(query);
    if (query !== committed.current) {
      committed.current = query;
      setDraft(query);
    }
  }

  const cancel = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => cancel, []);

  const commit = (next: string, send: (query: string) => void) => {
    cancel();
    committed.current = next;
    send(next);
  };

  return {
    draft,
    submit: () => {
      cancel();
      const kept = onSubmit(draft);
      committed.current = kept;
      setDraft(kept);
    },
    type: (next: string) => {
      setDraft(next);
      cancel();
      timer.current = setTimeout(() => commit(next, onQuery), COMMIT_DELAY_MS);
    },
  };
}
