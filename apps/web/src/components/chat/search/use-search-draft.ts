import { useEffect, useRef, useState } from "react";

const COMMIT_DELAY_MS = 200;

export function useSearchDraft(
  query: string,
  onQuery: (query: string) => void
) {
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

  const commit = (next: string) => {
    cancel();
    committed.current = next;
    onQuery(next);
  };

  return {
    commit: () => commit(draft),
    draft,
    type: (next: string) => {
      setDraft(next);
      cancel();
      timer.current = setTimeout(() => commit(next), COMMIT_DELAY_MS);
    },
  };
}
